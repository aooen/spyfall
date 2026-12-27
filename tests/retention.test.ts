import { Database } from 'bun:sqlite'
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/app'
import { createRoom } from '../server/engine'
import type { Action, State } from '../shared'

const day = 86_400_000
const randomToken = () => randomBytes(32).toString('hex')
const register = { type: 'name', name: 'Player' } as const
let directory: string
let dbPath: string
let now: number
let app: ReturnType<typeof createApp>

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'spyfall-expiry-'))
  dbPath = join(directory, 'test.sqlite')
  now = Date.UTC(2026, 11, 12)
})
afterEach(() => {
  app.close()
  rmSync(directory, { recursive: true, force: true })
})

function request(token: string, action?: Action, key = randomBytes(16).toString('hex')) {
  return app.app.request(action ? '/api/action' : '/api/state', {
    method: action ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: action && JSON.stringify({ key, action, phase: null, roomId: null, roundId: null }),
  })
}

async function state(token: string, action?: Action, key?: string) {
  const response = await request(token, action, key)
  expect(response.status).toBe(200)
  return (await response.json()) as State
}

test('migrates existing rooms and preserves legacy retry keys for one day across restarts', async () => {
  const token = randomToken()
  const secret = createHash('sha256').update(token).digest('hex')
  const key = randomBytes(16).toString('hex')
  const host = { id: 'host', name: 'Sam' }
  const room = createRoom('one', 'Friday', host)
  const legacy = new Database(dbPath, { create: true })
  legacy.exec(`
    CREATE TABLE members (secret TEXT PRIMARY KEY, id TEXT UNIQUE, name TEXT, roomId TEXT);
    CREATE TABLE rooms (id TEXT PRIMARY KEY, body TEXT, phase TEXT, due INTEGER, seen INTEGER, revision INTEGER);
    CREATE TABLE receipts (secret TEXT, key TEXT, PRIMARY KEY(secret, key)) WITHOUT ROWID;
  `)
  legacy.query('INSERT INTO members VALUES (?,?,?,?)').run(secret, host.id, host.name, room.id)
  legacy
    .query('INSERT INTO rooms VALUES (?,?,?,NULL,?,1)')
    .run(room.id, JSON.stringify(room), room.phase, now)
  legacy.query('INSERT INTO receipts VALUES (?,?)').run(secret, key)
  legacy.close()

  app = createApp({ dbPath, now: () => now })
  now += day / 2
  expect((await state(token, register, key)).room?.id).toBe(room.id)
  app.close()
  now += day / 2 + 60_000
  app = createApp({ dbPath, now: () => now })
  // The prior name command is no longer a retry and is rejected in a room.
  expect((await request(token, register, key)).status).toBe(409)
  expect((await state(token)).room?.id).toBe(room.id)
  app.close()
  now += day + 60_000
  app = createApp({ dbPath, now: () => now })
  expect((await state(token)).me).toBeNull()
  expect((await state(token, register)).rooms).toEqual([])
})

test('guest activity protects a room and its seats, while idle rooms and detached identities expire', async () => {
  app = createApp({ dbPath, now: () => now })
  const host = randomToken()
  const guest = randomToken()
  const idle = randomToken()
  const outsider = randomToken()
  for (const token of [host, idle, outsider]) await state(token, register)
  const room = (await state(host, { type: 'create', name: 'Friends' })).room!
  await state(idle, { type: 'create', name: 'Abandoned' })
  await state(guest, { type: 'name', name: 'Guest' })
  const before = await state(guest, { type: 'join', id: room.id })
  now += day / 2
  await state(guest)
  now += day / 2 + 60_000
  const after = await state(guest)
  expect(after.room?.players).toEqual(before.room?.players)
  expect(after.version).toBeGreaterThan(before.version)
  expect((await state(idle)).me).toBeNull()
  expect((await state(outsider)).me).toBeNull()
  expect((await state(host)).room?.id).toBe(room.id)
  expect((await state(outsider, register)).rooms?.map((r) => r.id)).toEqual([room.id])
})

test('rate limits new rooms and registrations without blocking retries or existing seats', async () => {
  app = createApp({ dbPath: ':memory:', now: () => now })
  const players = Array.from({ length: 120 }, randomToken)
  const create = { type: 'create', name: 'Friday' } as const
  const key = randomBytes(16).toString('hex')
  for (const token of players) await state(token, register)
  for (const token of players.slice(0, 30)) await state(token, create, key)
  const visitor = randomToken()
  expect((await request(visitor, register)).status).toBe(429)
  const denied = await request(players[30], create, key)
  expect(denied.status).toBe(429)
  expect(denied.headers.get('Retry-After')).toBe('60')
  expect((await state(players[0], create, key)).room?.name).toBe(create.name)
  expect((await state(players[30])).rooms).toHaveLength(30)
  now += 60_000
  expect((await state(visitor, register)).me?.name).toBe(register.name)
  expect((await state(players[30], create, key)).room?.name).toBe(create.name)
})
