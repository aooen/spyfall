import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { gameRulesFor, jobName, matchLocale, messages, placesFor, roleMessage } from '../i18n'
import { resultRole, type Action, type RoomView, type State, type Summary } from '../shared'
import type { Room } from './engine'
import { publicError } from './errors'

type Seat = {
  state: State & { lastResult?: Room['lastResult'] }
  rooms(): Summary[]
  execute(action: Action): State
}

class McpInputError extends Error {}
const digest = (value: string) => createHash('sha256').update(value).digest()
const roundId = z.string().uuid()
const roomId = z.string().uuid()

function toolsFor(open: (secret: string) => Seat, locale: string) {
  const t = messages(locale)
  const locations = new Map(placesFor(locale).map((p) => [p.id, p.name]))
  const confirmed = z.literal(true).describe(t.mcpConfirmed)
  function personalResult(result: NonNullable<RoomView['result']>, id: string) {
    const { myRole, myTeam } = resultRole(result, id)
    return {
      ...result,
      myRole,
      myTeam,
      roleMessage: roleMessage(locale, myRole, myTeam),
      placeName: locations.get(result.place),
    }
  }
  const server = new McpServer(
    { name: 'spyfall', version: '1.0.0' },
    {
      instructions: t.mcpInstructions,
    },
  )
  const seat = (token: string) => open('ai:' + digest(token).toString('hex'))
  function reply(run: () => unknown) {
    try {
      return { content: [{ type: 'text' as const, text: JSON.stringify(run()) }] }
    } catch (error) {
      const text =
        error instanceof McpInputError ? error.message : (publicError(error, locale) ?? t.mcpRequestFailed)
      return { isError: true, content: [{ type: 'text' as const, text }] }
    }
  }
  server.registerTool(
    'get_rules',
    {
      description: t.mcpGetRules,
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    () => reply(() => gameRulesFor(locale)),
  )
  server.registerTool(
    'register_player',
    {
      description: t.mcpRegisterPlayer,
      inputSchema: { name: z.string().trim().min(1).max(12) },
    },
    ({ name }) =>
      reply(() => {
        const token = randomBytes(32).toString('hex')
        const { me } = seat(token).execute({ type: 'name', name })
        return { token, me }
      }),
  )
  function tool<T extends z.ZodRawShape>(
    name: string,
    description: string,
    inputSchema: T,
    run: (s: Seat, args: z.infer<z.ZodObject<T>>) => unknown,
  ) {
    const schema: z.ZodObject = z.object({
      token: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .describe(t.mcpToken),
      ...inputSchema,
    })
    server.registerTool(name, { description, inputSchema: schema }, ({ token, ...args }) =>
      reply(() => {
        const s = seat(String(token))
        if (!s.state.me) throw new McpInputError(t.mcpInvalidToken)
        return run(s, args as z.infer<z.ZodObject<T>>)
      }),
    )
  }
  function current(s: Seat, id?: string) {
    const room = s.state.room
    if (!room) throw new McpInputError(t.mcpJoinFirst)
    if (id && room.roundId !== id) throw new McpInputError(t.mcpRoundChanged)
    return room
  }

  tool('list_rooms', t.mcpListRooms, {}, (s) => s.rooms())
  tool('join_room', t.mcpJoinRoom, { roomId }, (s, a) => {
    const state = s.execute({ type: 'join', id: a.roomId })
    return { me: state.me, roomId: state.room?.id }
  })
  tool('get_state', t.mcpGetState, {}, (s) => {
    const { me, room, now, lastResult } = s.state
    if (!room) return { me, room: null }
    const { players, card, deadline, result, ...view } = room
    return {
      me,
      ...view,
      playerCount: players.length,
      result: result && personalResult(result, me!.id),
      lastResult: lastResult && { roundId: lastResult.roundId, ...personalResult(lastResult.result, me!.id) },
      secondsLeft: deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000)),
      card: card && {
        ...card,
        placeName: card.place ? locations.get(card.place) : undefined,
        job: card.job ? jobName(locale, card.place, card.job) : undefined,
      },
    }
  })
  tool('get_players', t.mcpGetPlayers, {}, (s) => current(s).players)
  tool('get_locations', t.mcpGetLocations, {}, () => Object.fromEntries(locations))
  tool(
    'vote',
    t.mcpVote,
    {
      roundId,
      target: z.string().uuid().nullable(),
      voteRound: z.number().int().positive(),
      ballotVersion: z.number().int().nonnegative(),
    },
    (s, a) => {
      const room = current(s, a.roundId)
      if (room.vote?.ballotVersion !== a.ballotVersion) throw new McpInputError(t.mcpBallotChanged)
      return s.execute({ type: 'vote', target: a.target, voteRound: a.voteRound }).room?.vote
    },
  )
  tool(
    'guess_location',
    t.mcpGuessLocation,
    {
      roundId,
      place: z.string(),
      confirmed,
    },
    (s, a) => {
      current(s, a.roundId)
      const result = s.execute({ type: 'guess', place: a.place }).room?.result
      return result && personalResult(result, s.state.me!.id)
    },
  )
  tool(
    'end_session',
    t.mcpEndSession,
    {
      roomId,
      confirmed,
    },
    (s, a) => {
      const room = s.state.room
      if (room && room.id !== a.roomId) throw new McpInputError(t.mcpRoomChanged)
      if (room && room.phase !== 'lobby') throw new McpInputError(t.mcpWaitForLobby)
      if (room) s.execute({ type: 'leave' })
      return { left: true, room: null }
    },
  )
  tool(
    'leave_room',
    t.mcpLeaveRoom,
    {
      roomId,
      roundId: roundId.nullable(),
      confirmed,
    },
    (s, a) => {
      const room = current(s)
      if (room.id !== a.roomId || room.roundId !== a.roundId) throw new McpInputError(t.mcpCheckRoom)
      s.execute({ type: 'leave' })
      return { left: true }
    },
  )
  return server
}

// A gateway key can restrict access to the endpoint. It never identifies a player.
export function createMcpHandler(config: string) {
  const key = config ? digest(config) : null
  return async (request: Request, open: (secret: string) => Seat) => {
    const bearer = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (key && (!bearer || !timingSafeEqual(digest(bearer), key))) {
      return new Response(null, { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="spyfall"' } })
    }
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
    const server = toolsFor(open, matchLocale(request.headers.get('accept-language') ?? ''))
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })
    try {
      await server.connect(transport)
      return await transport.handleRequest(request)
    } finally {
      await server.close()
    }
  }
}
