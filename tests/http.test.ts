import { afterEach, beforeEach, expect, test } from 'bun:test'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/app'
import { places, type Action, type Command, type State } from '../shared'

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
  await state(host, command({ type: 'leave' }, restored))
  const remaining = (await state(guest)).room!
  expect(remaining.players).toHaveLength(12)
  expect(remaining.players.some((p) => p.id === remaining.hostId)).toBe(true)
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
  expect(bystander.tally[0]).toEqual({ id: caught.id, count: 1 })
  expect(bystander.tally.reduce((sum, p) => sum + p.count, 0)).toBe(1)
  const next = command({ type: 'next', voteRound }, voting)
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
  const again = (await state(host)).room!
  expect(again.phase).toBe('lobby')
  expect(again.settings.excluded).toContain('bank')
  expect(again.settings.pinned).toBeNull()
  expect(again.players).toHaveLength(13)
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
