import { afterEach, beforeEach, expect, test } from 'bun:test'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/app'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { places, type Action, type Command, type State } from '../shared'
import { gameRulesFor, messages, placesFor, roleMessage } from '../i18n'

let app: ReturnType<typeof createApp>
let directory: string
let now: number
const openApp = () => createApp({ dbPath: join(directory, 'test.sqlite'), now: () => now })

beforeEach(() => {
  now = Date.UTC(2026, 11, 12)
  directory = mkdtempSync(join(tmpdir(), 'spyfall-http-'))
  app = openApp()
})
afterEach(() => {
  app.close()
  rmSync(directory, { recursive: true, force: true })
})

function command(action: Action, room?: State['room']): Command {
  return {
    key: randomBytes(16).toString('hex'),
    revision: room?.revision,
    ballotVersion: room?.vote?.ballotVersion,
    roomId: room?.id ?? null,
    roundId: room?.roundId ?? null,
    phase: room?.phase ?? null,
    action,
  }
}

function request(token: string, body?: Command, since?: number) {
  const url = new URL(body ? '/api/action' : '/api/state', 'http://localhost')
  if (since !== undefined) url.searchParams.set('since', String(since))
  return app.fetch(
    new Request(url, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

async function state(token: string, body?: Command): Promise<State> {
  const res = await request(token, body)
  if (!res.ok) throw new Error(`${body?.action.type ?? 'GET'} ${res.status}: ${await res.text()}`)
  return (await res.json()) as State
}

async function rejected(token: string, body?: Command) {
  const res = await request(token, body)
  expect(res.status).toBeGreaterThanOrEqual(400)
  expect(res.status).toBeLessThan(500)
  expect(await res.json()).toMatchObject({ error: expect.any(String) })
}

async function lobby(count: number) {
  const users = await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const token = randomBytes(32).toString('hex')
      const { me } = await state(token, command({ type: 'name', name: '참가자' + (i + 1) }))
      return { token, id: me!.id }
    }),
  )
  const host = users[0].token
  const create = command({ type: 'create', name: '토요일 모임' })
  const { room } = await state(host, create)
  // The phone lost the first response and resubmitted the identical operation.
  expect((await state(host, create)).room?.id).toBe(room!.id)
  await Promise.all(users.slice(1).map((u) => state(u.token, command({ type: 'join', id: room!.id }))))
  const view = (await state(host)).room!
  expect(view.players).toHaveLength(count)
  return { host, users, view }
}

test('subpath keeps the query on redirects and scopes health, API and authentication', async () => {
  for (const basePath of ['/spyfall', '/games/spyfall/']) {
    const scoped = createApp({ dbPath: ':memory:', basePath })
    try {
      const prefix = basePath.replace(/\/$/, '')
      const redirect = await scoped.app.request(prefix + '?room=one')
      expect(redirect.status).toBe(308)
      expect(redirect.headers.get('location')).toBe(prefix + '/?room=one')
      expect((await scoped.app.request(prefix + '/health')).status).toBe(200)
      expect((await scoped.app.request('/api/state')).status).toBe(404)
      expect((await scoped.app.request(prefix + '/api/state')).status).toBe(401)
      const headers = {
        Authorization: 'Bearer ' + randomBytes(32).toString('hex'),
        'Content-Type': 'application/json',
      }
      const post = await scoped.app.request(prefix + '/api/action', {
        method: 'POST',
        headers,
        body: JSON.stringify(command({ type: 'name', name: '별이' })),
      })
      expect(post.status).toBe(200)
      const state = await scoped.app.request(prefix + '/api/state', { headers })
      expect(((await state.json()) as State).me?.name).toBe('별이')
    } finally {
      scoped.close()
    }
  }
})

test('room list, access checks, kick and restoration of an idle lobby', async () => {
  const { host, users, view } = await lobby(14)
  const guest = users[1].token
  const visitor = randomBytes(32).toString('hex')
  await rejected('invalid')
  await rejected(visitor, command({ type: 'name', name: '  ' }))
  await rejected(visitor, command({ type: 'join', id: view.id }))
  const list = await state(visitor, command({ type: 'name', name: '구경꾼' }))
  expect(list.rooms).toEqual([{ id: view.id, name: '토요일 모임', count: 14, host: '참가자1' }])
  expect(JSON.stringify(view.players)).not.toContain(host)
  await rejected(guest, command({ type: 'kick', target: users[0].id }, view))
  await rejected(guest, command({ type: 'settings', settings: view.settings }, view))
  await rejected(guest, command({ type: 'start' }, view))
  await state(host, command({ type: 'kick', target: users[2].id }, view))
  expect((await state(users[2].token)).room).toBeFalsy()
  now += 24 * 60 * 60 * 1000
  app.close()
  app = openApp()
  const restored = (await state(guest)).room!
  expect(restored.players).toHaveLength(13)
  expect(restored.phase).toBe('lobby')
  expect(restored.hostId).toBe(users[0].id)
  const other = await lobby(3)
  const waiting = request(guest, undefined, (await state(guest)).version)
  await Bun.sleep(10)
  const closed = await state(host, command({ type: 'leave' }, restored))
  expect(closed.room).toBeUndefined()
  expect(closed.rooms?.map((r) => r.id)).toEqual([other.view.id])
  expect(((await (await waiting).json()) as State).rooms).toEqual(closed.rooms)
  await rejected(visitor, command({ type: 'join', id: view.id }))
  app.close()
  app = openApp()
  for (const user of users) {
    const returned = await state(user.token)
    expect(returned.me?.id).toBe(user.id)
    expect(returned.room).toBeUndefined()
    expect(returned.rooms).toEqual(closed.rooms)
  }
  expect(
    (await state(users[3].token, command({ type: 'join', id: other.view.id }))).room?.players,
  ).toHaveLength(4)
})

test('lobby long polls wake on a settings update and stale actions cannot overwrite it', async () => {
  const { host, users, view } = await lobby(4)
  const guest = users[1].token
  const before = await state(guest)
  const pending = Promise.resolve(request(guest, undefined, before.version))
  let complete = false
  const answer = pending.then((res) => {
    complete = true
    return res
  })
  await Bun.sleep(10)
  expect(complete).toBe(false)
  const settings = { ...view.settings, seconds: 323 }
  const updated = await state(host, command({ type: 'settings', settings }, view))
  const response = await answer
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toContain('no-store')
  const after = (await response.json()) as State
  expect(after.me?.id).toBe(users[1].id)
  expect(after.version).toBeGreaterThan(before.version)
  expect(after.room?.revision).toBe(updated.room!.revision)
  expect(after.room?.settings).toEqual(settings)
  await rejected(host, command({ type: 'settings', settings: view.settings }, view))
  await rejected(host, command({ type: 'start' }, view))
  expect((await state(host)).room).toEqual(updated.room!)
}, 2000)

test('thirteen phones keep private cards, anonymous votes and results across restarts', async () => {
  const { host, users, view } = await lobby(13)
  const outsider = randomBytes(32).toString('hex')
  await state(outsider, command({ type: 'name', name: '외부인' }))
  const settings = { ...view.settings, spies: 2, fools: 1, seconds: 89, jobs: true, pinned: 'bank' }
  const configured = (await state(host, command({ type: 'settings', settings }, view))).room!
  expect((await state(users[1].token)).room!.settings).toEqual(settings)
  const start = command({ type: 'start' }, configured)
  const countdown = (await state(host, start)).room!
  expect(countdown.phase).toBe('countdown')
  expect(countdown.card).toBeUndefined()
  expect((await state(outsider)).rooms).toEqual([])
  await rejected(outsider, command({ type: 'join', id: view.id }))
  await rejected(host, command({ type: 'kick', target: users[1].id }, countdown))
  now += 3000
  const cards = await Promise.all(
    users.map(async (user) => ({ ...user, room: (await state(user.token)).room! })),
  )
  expect(cards.every((user) => user.room.phase === 'reveal')).toBe(true)
  const spies = cards.filter(({ room }) => room.card!.spy)
  const town = cards.filter(({ room }) => !room.card!.spy)
  const fools = town.filter(({ room }) => room.card!.place !== 'bank')
  expect(spies).toHaveLength(2)
  expect(fools).toHaveLength(1)
  for (const { room } of spies) {
    expect(room.card).toEqual({ spy: true })
    expect(JSON.stringify(room)).not.toContain('"bank"')
  }
  for (const { room } of town) {
    const place = places.find((p) => p.id === room.card!.place)!
    expect(place.jobs).toContain(room.card!.job!)
    expect(room.result).toBeUndefined()
  }
  app.close()
  now += 5000
  app = openApp()
  for (const { token, room } of cards) {
    const restored = (await state(token)).room!
    expect(restored.phase).toBe('play')
    expect(restored.card).toEqual(room.card!)
    expect(restored.deadline).toBe(now + 89_000)
  }
  // No phone was awake to request the end of the timer.
  now += 92_000
  const voting = (await state(town[0].token)).room!
  expect(voting.phase).toBe('vote')
  const voteRound = voting.vote!.voteRound
  const vote = (target: string) => command({ type: 'vote', target, voteRound }, voting)
  const caught = spies[0]
  await rejected(caught.token, vote(town[0].id))
  const first = vote(town[1].id)
  const inTransit = vote(town[2].id)
  const voted = (await state(town[0].token, first)).room!
  const update = command({ type: 'vote', target: caught.id, voteRound }, voted)
  const changed = (await state(town[0].token, update)).room!.vote!
  expect(changed.mine).toBe(caught.id)
  await rejected(town[0].token, inTransit)
  // A retry of an already committed vote must not override the new vote.
  await state(town[0].token, first)
  const bystander = (await state(town[1].token)).room!.vote!
  expect(bystander.mine).toBeNull()
  expect(bystander).not.toHaveProperty('tally')
  expect(bystander.candidates).toEqual(voting.players.map((p) => p.id))
  await rejected(host, command({ type: 'next', voteRound }, voting))
  const next = command({ type: 'next', voteRound, confirmed: true }, voting)
  await rejected(users[1].token, next)
  const guessing = (await state(host, next)).room!
  expect(guessing.phase).toBe('guess')
  expect(guessing.caughtId).toBe(caught.id)
  await rejected(town[0].token, vote(town[1].id))
  const guess = command({ type: 'guess', place: 'bank' }, guessing)
  await rejected(spies[1].token, guess)
  const result = (await state(caught.token, guess)).room!.result!
  expect(result.winner).toBe('spies')
  expect([...result.spies].sort()).toEqual(spies.map((u) => u.id).sort())
  expect(result.fools).toEqual([fools[0].id])
  now += 16_000
  const finished = (await state(host)).room!
  expect(finished.phase).toBe('result')
  expect(finished.canLeave).toBe(false)
  const guestResult = (await state(users[1].token)).room!
  expect(guestResult.canLeave).toBe(false)
  await rejected(users[1].token, command({ type: 'abort' }, guestResult))
  await rejected(users[1].token, command({ type: 'leave' }, guestResult))
  const early = (await state(users[1].token, command({ type: 'return_lobby' }, guestResult))).room!
  expect(early).toMatchObject({ phase: 'lobby', id: finished.id, roundId: null, canLeave: true })
  expect(early.players).toHaveLength(13)
  expect(early.result).toBeUndefined()
  expect(early.settings.excluded).toContain('bank')
  app.close()
  app = openApp()
  expect((await state(users[1].token)).room).toEqual(early)
  expect((await state(users[2].token)).room?.phase).toBe('result')
  expect((await state(users[1].token, command({ type: 'leave' }, early))).room).toBeUndefined()
  expect((await state(host)).room?.phase).toBe('result')
  const again = (await state(host, command({ type: 'return_lobby' }, finished))).room!
  expect(again.settings.excluded).toEqual(early.settings.excluded)
  expect((await state(users[2].token)).room?.phase).toBe('lobby')
  expect(again.phase).toBe('lobby')
  expect(again.settings.excluded).toContain('bank')
  expect(again.settings.pinned).toBeNull()
  expect(again.players).toHaveLength(12)
  expect((await state(host, start)).room!.phase).toBe('lobby')
})

test('a delayed host command cannot advance the next round in the same room', async () => {
  const { host, users, view } = await lobby(4)
  await state(host, command({ type: 'start' }, view))
  now += 8000
  const playing = (await state(host)).room!
  const delayed = command({ type: 'skip' }, playing)
  await rejected(users[1].token, command({ type: 'abort' }, playing))
  const again = (await state(host, command({ type: 'abort' }, playing))).room!
  expect(again.phase).toBe('lobby')
  await state(host, command({ type: 'start' }, again))
  now += 8000
  await rejected(host, delayed)
  const updated = (await state(host)).room!
  expect(updated.roundId).not.toBe(playing.roundId)
  expect(updated.phase).toBe('play')
  expect((await state(host, command({ type: 'skip' }, updated))).room!.phase).toBe('vote')
})

test('a minute without a host heartbeat enables leaving but never removes players automatically', async () => {
  const { host, users, view } = await lobby(5)
  const guest = users[1].token
  await state(host, command({ type: 'start' }, view))
  now += 59_999
  const playing = (await state(guest)).room!
  expect(playing.phase).toBe('play')
  expect(playing.canLeave).toBe(false)
  const leave = () => command({ type: 'leave' }, playing)
  await rejected(guest, leave())
  app.close()
  app = openApp()
  now++
  expect((await state(guest)).room!.canLeave).toBe(true)
  expect((await state(host)).room!.players).toHaveLength(5)
  await rejected(guest, leave())
  now += 60_000
  expect((await state(guest, leave())).room).toBeFalsy()
  expect((await state(host)).room!.phase).toBe('play')
})

test('MCP is opt-in, scoped to the configured path and rejects unauthenticated requests', async () => {
  expect((await app.app.request('/mcp')).status).toBe(404)
  const scoped = createApp({ dbPath: ':memory:', mcpKey: 'test-key', basePath: '/spyfall' })
  try {
    expect((await scoped.app.request('/mcp')).status).toBe(404)
    const endpoint = '/spyfall/mcp'
    expect((await scoped.app.request(endpoint)).status).toBe(401)
    expect((await scoped.app.request(endpoint, { headers: { Authorization: 'Bearer wrong' } })).status).toBe(
      401,
    )
    const headers = { Authorization: 'Bearer test-key' }
    expect((await scoped.app.request(endpoint, { headers })).status).toBe(405)
    for (const origin of ['https://example.com', 'http://localhost', 'null', '']) {
      const request = new Request('http://localhost' + endpoint, {
        method: 'POST',
        headers: { ...headers, Origin: origin },
      })
      expect((await scoped.fetch(request)).status).toBe(403)
    }
  } finally {
    scoped.close()
  }
})

test('MCP reveals actual roles only at results and recovers a missed result for its participants', async () => {
  app.close()
  const open = () => createApp({ dbPath: join(directory, 'test.sqlite'), now: () => now, mcpKey: '' })
  app = open()
  const { host, view } = await lobby(1)
  async function call(name: string, args: Record<string, unknown>, language = 'ko-KR') {
    const response = await app.app.request('/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'Accept-Language': language,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    })
    const { result } = (await response.json()) as {
      result: { isError?: boolean; content: { text: string }[] }
    }
    expect(result.isError).not.toBe(true)
    return JSON.parse(result.content[0].text)
  }
  async function joinBot(name: string) {
    const { token } = await call('register_player', { name })
    await call('join_room', { token, roomId: view.id })
    return { token }
  }
  // Two fools guarantee an AI fool even if the human host gets the other card.
  const bots = await Promise.all(Array.from({ length: 9 }, (_, i) => joinBot('AI' + i)))
  const lobbyRoom = (await state(host)).room!
  const settings = { ...lobbyRoom.settings, spies: 3, fools: 2, pinned: 'bank', jobs: true }
  const ready = (await state(host, command({ type: 'settings', settings }, lobbyRoom))).room!
  const started = (await state(host, command({ type: 'start' }, ready))).room!
  now += 8100
  const playing = await Promise.all(bots.map((b) => call('get_state', b)))
  const fool = playing.findIndex((s) => !s.card.spy && s.card.place !== 'bank')
  const citizen = playing.findIndex((s) => s.card.place === 'bank')
  const spy = playing.findIndex((s) => s.card.spy)
  const englishCard = (await call('get_state', bots[citizen], 'en-US')).card
  expect(englishCard.place).toBe('bank')
  expect(englishCard.placeName).toBe('Bank')
  expect(placesFor('en').find((p) => p.id === 'bank')!.jobs).toContain(englishCard.job)
  expect(playing[citizen].card.placeName).toBe('은행')
  expect(placesFor('ko').find((p) => p.id === 'bank')!.jobs).toContain(playing[citizen].card.job)
  expect(playing[fool].card.spy).toBe(false)
  expect(Object.keys(playing[fool].card).sort()).toEqual(Object.keys(playing[citizen].card).sort())
  expect(playing[fool]).not.toHaveProperty('result')
  expect(playing[fool]).not.toHaveProperty('lastResult')
  const voting = (await state(host, command({ type: 'skip' }, (await state(host)).room))).room!
  const ballot = await call('get_state', bots[fool])
  expect(ballot).not.toHaveProperty('result')
  expect(ballot.vote).not.toHaveProperty('tally')
  expect(ballot.vote.candidates).toEqual(voting.players.map((p) => p.id))
  await call('vote', {
    ...bots[citizen],
    target: playing[fool].me.id,
    roundId: started.roundId,
    voteRound: 1,
    ballotVersion: 0,
  })
  const abstention = await call('vote', {
    ...bots[fool],
    target: null,
    roundId: started.roundId,
    voteRound: 1,
    ballotVersion: 0,
  })
  expect(abstention).toMatchObject({ abstained: true, submitted: 2, eligible: 7 })
  expect((await call('get_state', bots[spy])).vote).toMatchObject({
    abstained: false,
    submitted: 2,
    eligible: 7,
  })
  const web = await state(host, command({ type: 'next', voteRound: 1, confirmed: true }, voting))
  expect(web.room?.result).not.toHaveProperty('myRole')
  const { result } = await call('get_state', bots[fool])
  expect(result.myRole).toBe('fool')
  expect(result.roleMessage).toBe(roleMessage('ko', 'fool', 'citizens'))
  const englishResult = (await call('get_state', bots[fool], 'en-US')).result
  expect(englishResult.roleMessage).toBe(roleMessage('en', 'fool', 'citizens'))
  expect(englishResult.placeName).toBe('Bank')
  expect(result.placeName).toBe(playing[citizen].card.placeName)
  expect((await call('get_state', bots[citizen])).result.myRole).toBe('citizen')
  now += 16000
  app.close()
  app = open()
  expect((await call('get_state', bots[spy])).phase).toBe('result')
  await state(host, command({ type: 'abort' }, web.room))
  expect((await call('get_state', bots[spy])).lastResult.myRole).toBe('spy')
  expect((await call('get_state', bots[fool])).lastResult).toEqual({ ...result, roundId: started.roundId })
  const lateBot = await joinBot('신규')
  expect(await call('get_state', lateBot)).not.toHaveProperty('lastResult')
  const returned = await state(host)
  expect(returned).not.toHaveProperty('lastResult')
  expect(returned.room).not.toHaveProperty('lastResult')
  const foolsOnly = { ...returned.room!.settings, spies: 0, fools: 2, excluded: [], pinned: 'bank' }
  const secondLobby = await state(host, command({ type: 'settings', settings: foolsOnly }, returned.room))
  const second = await state(host, command({ type: 'start' }, secondLobby.room))
  expect(await call('get_state', bots[fool])).not.toHaveProperty('lastResult')
  now += 8100
  const allBots = [...bots, lateBot]
  const cards = await Promise.all(allBots.map((b) => call('get_state', b)))
  const caught = cards.findIndex((s) => s.card.place !== 'bank')
  const observer = cards.findIndex((s) => s.card.place === 'bank')
  const roundId = second.room!.roundId
  const poll = await state(host, command({ type: 'skip' }, (await state(host)).room))
  await call('vote', {
    ...allBots[observer],
    target: cards[caught].me.id,
    roundId,
    voteRound: 1,
    ballotVersion: 0,
  })
  await state(host, command({ type: 'next', voteRound: 1, confirmed: true }, poll.room))
  const guessing = await call('get_state', allBots[caught])
  expect(guessing).toMatchObject({ phase: 'guess', shownPlace: cards[caught].card.place })
  expect(await call('get_state', allBots[observer])).not.toHaveProperty('shownPlace')
  const won = await call('guess_location', { ...allBots[caught], roundId, place: 'bank', confirmed: true })
  expect(won).toMatchObject({ winner: 'fools', myTeam: 'fools', myRole: 'fool' })
  expect(won.roleMessage).toBe(roleMessage('ko', 'fool', 'fools'))
})

test('MCP shares web rules and keeps separate persistent seats and cards', async () => {
  const tokens: string[] = []
  function reopen() {
    app.close()
    app = createApp({ dbPath: join(directory, 'test.sqlite'), now: () => now, mcpKey: '' })
  }
  reopen()
  const { host, view } = await lobby(1)
  const clients = await Promise.all(
    ['en', 'ko-KR', 'en-US'].map(async (language) => {
      const client = new Client({ name: 'test', version: '1.0.0' })
      await client.connect(
        new StreamableHTTPClientTransport(new URL('http://localhost/mcp'), {
          requestInit: { headers: { 'Accept-Language': language } },
          fetch: async (url, init) => app.fetch(new Request(url, init)),
        }),
      )
      return client
    }),
  )
  async function call(i: number, name: string, args: Record<string, unknown> = {}, fail = false) {
    const result = await clients[i].callTool({ name, arguments: { token: tokens[i], ...args } })
    const text = (result.content as { text: string }[])[0].text
    expect(Boolean(result.isError), text).toBe(fail)
    return fail ? text : JSON.parse(text)
  }
  try {
    expect((await clients[0].listTools()).tools.map((t) => t.name).sort()).toEqual([
      'end_session',
      'get_locations',
      'get_players',
      'get_rules',
      'get_state',
      'guess_location',
      'join_room',
      'leave_room',
      'list_rooms',
      'register_player',
      'vote',
    ])
    for (const [index, language] of ['en', 'ko'].entries()) {
      const tools = (await clients[index].listTools()).tools
      expect(tools.find((tool) => tool.name === 'get_rules')?.description).toBe(
        messages(language).mcpGetRules,
      )
      expect(await call(index, 'get_rules')).toEqual(gameRulesFor(language))
      expect(await call(index, 'list_rooms', { token: randomBytes(32).toString('hex') }, true)).toBe(
        messages(language).mcpInvalidToken,
      )
    }
    await call(0, 'get_state', {}, true)
    for (let i = 0; i < 3; i++) {
      const { me, token } = await call(0, 'register_player', { name: '로봇' + i })
      expect(me).toMatchObject({ name: '로봇' + i, ai: true })
      expect(token).toMatch(/^[a-f0-9]{64}$/)
      tokens.push(token)
    }
    expect(new Set(tokens).size).toBe(3)
    expect((await call(0, 'list_rooms'))[0].id).toBe(view.id)
    expect(Object.keys(await call(0, 'get_locations'))).toHaveLength(52)
    expect((await call(0, 'get_locations')).bank).toBe('Bank')
    expect((await call(1, 'get_locations')).bank).toBe('은행')
    for (let i = 0; i < 3; i++) await call(i, 'join_room', { roomId: view.id })
    const room = (await state(host)).room!
    expect(room.players.map((p) => !!p.ai)).toEqual([false, true, true, true])
    expect(await call(1, 'get_players')).toEqual(room.players)
    expect((await state(tokens[0])).me).toBeNull()
    for (const token of tokens) expect(JSON.stringify(room)).not.toContain(token)
    await state(host, command({ type: 'start' }, room))
    now += 8100
    const cards = await Promise.all(clients.map((_, i) => call(i, 'get_state')))
    const spy = cards.findIndex((s) => s.card.spy)
    const voter = cards.findIndex((s) => !s.card.spy)
    const roundId = cards[voter].roundId
    if (spy >= 0) expect(cards[spy].card).toEqual({ spy: true })
    expect(cards[voter]).not.toHaveProperty('notes')
    reopen()
    expect((await call(1, 'get_state', { token: tokens[0] })).me).toEqual(room.players[1])
    expect((await call(voter, 'get_state')).card).toEqual(cards[voter].card)
    const playing = (await state(host)).room!
    const end = { roomId: room.id, confirmed: true }
    await call(1, 'end_session', end, true)
    const voting = (await state(host, command({ type: 'skip' }, playing))).room!
    const target = spy < 0 ? room.hostId : cards[spy].me.id
    const ballot = { roundId, target, ballotVersion: 0, voteRound: 1 }
    if (spy >= 0) await call(spy, 'vote', ballot, true)
    expect((await call(voter, 'vote', ballot)).mine).toBe(target)
    await call(voter, 'vote', ballot, true)
    const guess = (await state(host, command({ type: 'next', voteRound: 1, confirmed: true }, voting))).room!
    expect(guess.phase).toBe('guess')
    const input = { roundId, place: cards[voter].card.place, confirmed: true }
    await call(voter, 'guess_location', input, true)
    if (spy >= 0) {
      await call(spy, 'guess_location', { ...input, confirmed: false }, true)
      expect((await call(spy, 'guess_location', input)).winner).toBe('spies')
    } else await state(host, command({ type: 'guess', place: input.place }, guess))
    now += 16000
    await call(1, 'end_session', end, true)
    await state(host, command({ type: 'abort' }, (await state(host)).room))
    await call(0, 'leave_room', { roomId: room.id, roundId: null, confirmed: true })
    expect((await state(host)).room?.players).toHaveLength(3)
    await call(1, 'end_session', { ...end, confirmed: false }, true)
    await call(1, 'end_session', { ...end, roomId: crypto.randomUUID() }, true)
    expect((await state(host)).room?.players).toHaveLength(3)
    expect(await call(1, 'end_session', end)).toEqual({ left: true, room: null })
    expect(await call(1, 'end_session', end)).toEqual({ left: true, room: null })
    expect(await call(1, 'get_state')).toEqual({ me: room.players[2], room: null })
    expect((await state(host)).room?.players).toEqual([room.players[0], room.players[3]])
    await state(host, command({ type: 'leave' }, (await state(host)).room))
    expect((await call(2, 'get_state')).room).toBeNull()
    expect(await call(2, 'list_rooms')).toEqual([])
    await call(2, 'end_session', end)
    expect(await call(1, 'list_rooms')).toEqual([])
  } finally {
    await Promise.all(clients.map((client) => client.close()))
  }
}, 10000)

test('large groups can start a round and duplicate names trigger localized errors', async () => {
  const { view, host } = await lobby(20)
  const visitor = randomBytes(32).toString('hex')
  await state(visitor, command({ type: 'name', name: view.players[0].name }))
  for (const lang of ['en', 'ko']) {
    const response = await app.app.request('/api/action', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + visitor,
        'Content-Type': 'application/json',
        'Accept-Language': lang,
      },
      body: JSON.stringify(command({ type: 'join', id: view.id })),
    })
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: messages(lang).errorDuplicateName })
  }
  expect((await state(host, command({ type: 'start' }, view))).room?.players).toHaveLength(20)
})

test('shutdown wakes active long polls and rejects further database requests', async () => {
  const { host } = await lobby(3)
  const waiting = request(host, undefined, (await state(host)).version)
  await Bun.sleep(20)
  app.drain()
  expect((await waiting).status).toBe(503)
  app.close()
  expect((await request(host)).status).toBe(503)
}, 2000)
