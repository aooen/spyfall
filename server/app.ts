import { matchLocale, messages } from '../i18n'
import { GameError, publicError, type ErrorKey } from './errors'
import { Database } from 'bun:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Command, Player, State, Summary } from '../shared'
import { act, advance, createRoom, removePlayer, roomForPlayer, viewRoom, type Room } from './engine'
import { createMcpHandler } from './mcp'

type Member = Player & { roomId: string | null; active: number }
type Row = { body: string; seen: number; revision: number }
type Options = { dbPath: string; now?: () => number; basePath?: string; mcpKey?: string }
const stale = 'errorStale'
const rateLimited = 'errorRateLimited'
const minute = 60_000
const retention = 24 * 60 * minute

function canLeave(room: Room, actorId: string, hostIdleMs: number) {
  return room.phase === 'lobby' || (actorId !== room.hostId && hostIdleMs >= 60_000)
}

function requireThat(value: unknown, message: ErrorKey = stale): asserts value {
  if (!value) throw new GameError(message)
}

function label(input: unknown, max: number) {
  requireThat(typeof input === 'string', 'errorName')
  const name = input
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
  requireThat(name && [...name].length <= max, max === 12 ? 'errorPlayerName' : 'errorRoomName')
  return name
}

export function createApp({ dbPath, now = Date.now, basePath = '', mcpKey }: Options) {
  const prefix = basePath.replace(/\/+$/, '')
  if (!/^(?:\/[a-zA-Z0-9_~-][a-zA-Z0-9._~-]*)*$/.test(prefix)) {
    throw new Error('BASE_PATH must be a path such as /spy or /games/spy.')
  }
  const mcp = mcpKey === undefined ? null : createMcpHandler(mcpKey)
  const db = new Database(dbPath, { create: true, strict: true })
  db.exec(
    [
      'PRAGMA journal_mode=WAL',
      'PRAGMA synchronous=FULL',
      'PRAGMA busy_timeout=5000',
      'CREATE TABLE IF NOT EXISTS members (secret TEXT PRIMARY KEY, id TEXT UNIQUE, name TEXT, roomId TEXT)',
      'CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, body TEXT, phase TEXT, due INTEGER, seen INTEGER, revision INTEGER)',
      'CREATE INDEX IF NOT EXISTS deadlines ON rooms(due)',
      'CREATE TABLE IF NOT EXISTS receipts (secret TEXT, key TEXT, PRIMARY KEY(secret, key)) WITHOUT ROWID',
      'CREATE TABLE IF NOT EXISTS clock (version INTEGER NOT NULL)',
      'INSERT INTO clock SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM clock)',
    ].join(';\n'),
  )

  // Migrate the original schema in place. Keep old retry keys for one more day.
  db.transaction(() => {
    if (db.query<{ user_version: number }, []>('PRAGMA user_version').get()!.user_version !== 0) return
    const time = now()
    db.exec('ALTER TABLE members ADD COLUMN active INTEGER NOT NULL DEFAULT 0')
    db.exec('ALTER TABLE receipts ADD COLUMN created INTEGER NOT NULL DEFAULT 0')
    db.query('UPDATE members SET active=COALESCE((SELECT seen FROM rooms WHERE id=members.roomId),?)').run(
      time,
    )
    db.query('UPDATE receipts SET created=?').run(time)
    db.exec('CREATE INDEX membersByRoom ON members(roomId,active)')
    db.exec('CREATE INDEX membersByActivity ON members(active)')
    db.exec('CREATE INDEX receiptsByAge ON receipts(created)')
    db.exec('PRAGMA user_version=1')
  }).immediate()

  const version = () => db.query<{ version: number }, []>('SELECT version FROM clock').get()!.version
  const member = (secret: string) =>
    db.query<Member, [string]>('SELECT id,name,roomId,active FROM members WHERE secret=?').get(secret)
  const read = (id: string) => db.query<Row, [string]>('SELECT * FROM rooms WHERE id=?').get(id)!
  const associate = (id: string, roomId: string | null) =>
    db.query('UPDATE members SET roomId=? WHERE id=?').run(roomId, id)
  function save(room: Room, seen: number) {
    if (!room.players.length) db.query('DELETE FROM rooms WHERE id=?').run(room.id)
    else
      db.query('INSERT OR REPLACE INTO rooms VALUES (?,?,?,?,?,?)').run(
        room.id,
        JSON.stringify(room),
        room.phase,
        room.deadline,
        seen,
        version() + 1,
      )
  }

  // No sockets own a seat. Long polls simply wait for the next committed snapshot.
  let draining = false
  let closed = false
  function drain() {
    draining = true
    wake()
  }
  const pending = new Set<() => void>()
  function wake() {
    for (const done of pending) done()
  }
  function wait(ms: number, signal: AbortSignal) {
    return new Promise<void>((resolve) => {
      const timer = setTimeout(done, ms)
      function done() {
        clearTimeout(timer)
        signal.removeEventListener('abort', done)
        pending.delete(done)
        resolve()
      }
      pending.add(done)
      if (signal.aborted) done()
      else signal.addEventListener('abort', done, { once: true })
    })
  }

  const bump = () => db.query('UPDATE clock SET version=version+1').run()
  // The host heartbeat controls leaving a game. Any seat can keep the room alive.
  const expire = db.transaction((cutoff: number) => {
    const rooms = db
      .query(
        `DELETE FROM rooms WHERE seen < ? AND NOT EXISTS (
      SELECT 1 FROM members WHERE roomId=rooms.id AND active >= ?
    )`,
      )
      .run(cutoff, cutoff)
    const members = db
      .query(
        `DELETE FROM members WHERE active < ? AND
      (roomId IS NULL OR NOT EXISTS (SELECT 1 FROM rooms WHERE id=members.roomId))`,
      )
      .run(cutoff)
    db.query('DELETE FROM receipts WHERE created < ?').run(cutoff)
    if (!rooms.changes && !members.changes) return false
    bump()
    return true
  })
  let nextSweep = 0
  function sweep(time: number) {
    if (time < nextSweep) return
    if (expire(time - retention)) wake()
    nextSweep = time + minute
  }
  sweep(now())
  const cleaner = setInterval(() => sweep(now()), minute)
  cleaner.unref()

  // Commit elapsed transitions independently, even if a subsequent command is rejected.
  const tick = db.transaction((time: number) => {
    const due = db.query<Row, [number]>('SELECT body,seen FROM rooms WHERE due<=?').all(time)
    for (const row of due) {
      const room: Room = JSON.parse(row.body)
      if (advance(room, time)) save(room, row.seen)
    }
    if (due.length) bump()
    return due.length > 0
  })
  function sync(secret: string, time: number, heartbeat: boolean) {
    if (closed) throw new Error('Server closed')
    sweep(time)
    if (tick(time)) wake()
    const me = member(secret)
    if (heartbeat && me && time - me.active >= minute) {
      db.query('UPDATE members SET active=? WHERE secret=?').run(time, secret)
    }
    if (heartbeat && me?.roomId) {
      const row = read(me.roomId)
      if (JSON.parse(row.body).hostId === me.id) {
        db.query('UPDATE rooms SET seen=? WHERE id=?').run(time, me.roomId)
        if (time - row.seen >= 60_000) {
          bump()
          wake()
        }
      }
    }
    return me
  }

  function lobbyList() {
    return db
      .query<Row, []>("SELECT body FROM rooms WHERE phase='lobby' ORDER BY rowid DESC")
      .all()
      .map(({ body }): Summary => {
        const room: Room = JSON.parse(body)
        return {
          id: room.id,
          name: room.name,
          count: room.players.length,
          host: room.players.find((p) => p.id === room.hostId)!.name,
        }
      })
  }
  function identity(me: Member, secret: string): Player {
    return { id: me.id, name: me.name, ...(secret.startsWith('ai:') ? { ai: true } : {}) }
  }
  function snapshot(me: Member | null, time: number, secret = '') {
    const state: State & { lastResult?: Room['lastResult'] } = {
      now: time,
      version: version(),
      me: me && identity(me, secret),
    }
    if (!me) return state
    if (me.roomId) {
      const { body, seen, revision } = read(me.roomId)
      const room = roomForPlayer(JSON.parse(body), me.id)
      if (state.me?.ai && room.phase === 'lobby' && room.lastResult?.aiIds.includes(me.id)) {
        state.lastResult = room.lastResult
      }
      state.room = {
        ...viewRoom(room, me.id),
        revision,
        canLeave: canLeave(room, me.id, time - seen),
      }
    } else {
      state.rooms = lobbyList()
    }
    return state
  }

  function apply(secret: string, me: Member | null, command: Command, time: number) {
    const { roomId, roundId, phase, action } = command
    requireThat(action && typeof action === 'object' && roomId === (me?.roomId ?? null))
    if (!roomId) {
      requireThat(roundId === null && phase === null)
      if (action.type === 'name') {
        const name = label(action.name, 12)
        if (me) db.query('UPDATE members SET name=? WHERE secret=?').run(name, secret)
        else db.query('INSERT INTO members VALUES (?,?,?,NULL,?)').run(secret, randomUUID(), name, time)
        return
      }
      requireThat(me, 'errorRegister')
      const player = identity(me, secret)
      if (action.type === 'create') {
        const room = createRoom(randomUUID(), label(action.name, 30), player)
        save(room, time)
        associate(me.id, room.id)
        return
      }
      requireThat(action.type === 'join' && typeof action.id === 'string')
      const row = read(action.id)
      requireThat(row, 'errorMissingRoom')
      const room: Room = JSON.parse(row.body)
      requireThat(room.phase === 'lobby', 'errorStarted')
      requireThat(!room.players.some((p) => p.name === me.name), 'errorDuplicateName')
      room.players.push(player)
      // A participant-only MCP client cannot operate the host controls.
      if (!player.ai && room.players.find((p) => p.id === room.hostId)?.ai) room.hostId = player.id
      save(room, room.hostId === player.id ? time : row.seen)
      associate(me.id, room.id)
      return
    }

    requireThat(me && me.roomId === roomId)
    const { body, seen, revision } = read(roomId)
    const room: Room = JSON.parse(body)
    const visible = roomForPlayer(room, me.id)
    requireThat(visible.roundId === roundId && visible.phase === phase)
    if (visible !== room) requireThat(action.type === 'leave')
    if (phase === 'lobby') requireThat(command.revision === revision)
    if (action.type === 'vote') {
      // Other players may vote concurrently. Only my last ballot can invalidate my next one.
      requireThat(command.ballotVersion === (room.round?.ballotVersions[me.id] ?? 0), 'errorBallotChanged')
    }
    const host = room.hostId === me.id
    switch (action.type) {
      case 'leave':
        requireThat(phase === 'lobby' || (!host && time - seen >= 60_000), 'errorCannotLeave')
        if (host) {
          db.query('UPDATE members SET roomId=NULL WHERE roomId=?').run(roomId)
          db.query('DELETE FROM rooms WHERE id=?').run(roomId)
          return
        }
        removePlayer(room, me.id, time)
        associate(me.id, null)
        break
      case 'kick':
        requireThat(
          host &&
            phase === 'lobby' &&
            me.id !== action.target &&
            room.players.some((p) => p.id === action.target),
          'errorCannotKick',
        )
        removePlayer(room, action.target, time)
        associate(action.target, null)
        break
      case 'name':
      case 'create':
      case 'join':
        throw new GameError(stale)
      default:
        act(room, me.id, action, time)
    }
    save(room, host ? time : seen)
  }

  // Shared HTTP/MCP backstop, independent of client tokens and forwarded IP headers.
  const registrations = { limit: 120, times: [] as number[] }
  const creations = { limit: 30, times: [] as number[] }
  const commit = db.transaction((secret: string, me: Member | null, command: Command, time: number) => {
    const inserted = db.query('INSERT OR IGNORE INTO receipts VALUES (?,?,?)').run(secret, command.key, time)
    if (!inserted.changes) return false
    const budget =
      command.action?.type === 'name' && !me
        ? registrations
        : command.action?.type === 'create'
          ? creations
          : null
    if (budget) {
      while (budget.times.length && budget.times[0] <= time - minute) budget.times.shift()
      requireThat(budget.times.length < budget.limit, rateLimited)
    }
    apply(secret, me, command, time)
    bump()
    budget?.times.push(time)
    return true
  })

  const app = new Hono<{ Variables: { secret: string; locale: string } }>()
  app.use('*', async (c, next) => {
    if (draining) return c.body(null, 503)
    await next()
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store')
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'no-referrer')
    if (!c.res.headers.has('Content-Security-Policy'))
      c.header(
        'Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
      )
  })
  if (prefix) {
    // Relative browser URLs need the final slash, including on a direct visit.
    app.get(prefix, (c) => c.redirect(prefix + '/' + new URL(c.req.url).search, 308))
  }
  app.use(prefix + '/api/*', async (c, next) => {
    c.set('locale', matchLocale(c.req.header('accept-language') ?? ''))
    const token = c.req.header('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    if (!token) return c.json({ error: messages(c.get('locale')).errorToken }, 401)
    c.set('secret', createHash('sha256').update(token).digest('hex'))
    await next()
  })
  app.get(prefix + '/health', (c) => c.text('ok'))
  if (mcp) {
    // Browser clients are unsupported, including behind a reverse proxy.
    app.all(
      prefix + '/mcp',
      (c, next) => (c.req.raw.headers.has('origin') ? c.body(null, 403) : next()),
      bodyLimit({ maxSize: 65536 }),
      (c) =>
        mcp(c.req.raw, (secret) => {
          const time = now()
          const me = sync(secret, time, true)
          const state = snapshot(me, time, secret)
          return {
            state,
            rooms: () => state.rooms ?? lobbyList(),
            execute(action) {
              const room = state.room
              commit(
                secret,
                me,
                {
                  key: randomUUID().replaceAll('-', ''),
                  roomId: room?.id ?? null,
                  phase: room?.phase ?? null,
                  roundId: room?.roundId ?? null,
                  revision: room?.revision,
                  ballotVersion: room?.vote?.ballotVersion,
                  action,
                },
                time,
              )
              wake()
              return snapshot(member(secret), time, secret)
            },
          }
        }),
    )
  }
  app.get(prefix + '/api/state', async (c) => {
    const secret = c.get('secret')
    let time = now()
    const received = time
    let me = sync(secret, time, true)
    if (me && Number(c.req.query('since')) === version()) {
      const deadline = db.query<{ due: number | null }, []>('SELECT MIN(due) AS due FROM rooms').get()!.due
      let ms = Math.min(7000, (deadline ?? Infinity) - time)
      if (me.roomId) {
        const left = read(me.roomId).seen + 60_000 - time
        if (left > 0) ms = Math.min(ms, left)
      }
      await wait(ms, c.req.raw.signal)
      if (draining) return c.body(null, 503)
      time = now()
      me = sync(secret, time, false)
    }
    c.header('X-Wait-Ms', String(Math.max(0, time - received)))
    return c.json(snapshot(me, time))
  })

  app.post(prefix + '/api/action', bodyLimit({ maxSize: 16384 }), async (c) => {
    const secret = c.get('secret')
    const command = await c.req.json<Command>().catch(() => null)
    if (draining) return c.body(null, 503)
    if (!command || typeof command.key !== 'string' || !/^[a-f0-9]{32}$/.test(command.key))
      return c.json({ error: messages(c.get('locale')).errorInvalidRequest }, 400)
    const time = now()
    const me = sync(secret, time, true)
    try {
      if (commit(secret, me, command, time)) wake()
    } catch (error) {
      if (error instanceof GameError && error.message === rateLimited) {
        c.header('Retry-After', '60')
        return c.json({ error: messages(c.get('locale'))[rateLimited] }, 429)
      }
      const message = publicError(error, c.get('locale'))
      if (!message) throw error
      return c.json({ error: message }, 409)
    }
    return c.json(snapshot(member(secret), time))
  })

  return {
    fetch: app.fetch,
    drain,
    close() {
      if (closed) return
      closed = true
      clearInterval(cleaner)
      drain()
      db.close()
    },
    app,
    prefix,
  }
}
