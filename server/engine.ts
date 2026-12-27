import { GameError, type ErrorKey } from './errors'
import { randomInt, randomUUID } from 'node:crypto'
import {
  expansionIds,
  places,
  maxSpecialRoles,
  type GameAction,
  type Player,
  type RoomView,
  type Settings,
  type Team,
} from '../shared'

const byId = new Map(places.map((place) => [place.id, place]))

type Round = {
  roster: Player[]
  place: string
  spies: string[]
  fools: string[]
  cards: Record<string, NonNullable<RoomView['card']>>
  candidates: string[]
  votes: Record<string, string | null>
  ballotVersions: Record<string, number>
  voteRound: number
  caughtId?: string
  result?: RoomView['result']
  returned?: string[]
}

// Only plain values are persisted. Keep private round data separate from the public view.
export type Room = Pick<
  RoomView,
  'id' | 'name' | 'hostId' | 'players' | 'settings' | 'phase' | 'roundId' | 'deadline'
> & {
  round: Round | null
  lastResult?: { roundId: string; result: NonNullable<Round['result']>; aiIds: string[] }
}

export function createRoom(id: string, name: string, host: Player): Room {
  return {
    id,
    name,
    hostId: host.id,
    players: [host],
    phase: 'lobby',
    roundId: null,
    round: null,
    deadline: null,
    settings: { seconds: 480, spies: 1, fools: 0, jobs: false, pinned: null, excluded: [...expansionIds] },
  }
}

function ensure(condition: unknown, message: ErrorKey = 'errorAction'): asserts condition {
  if (!condition) throw new GameError(message)
}

function normalizeCounts(room: Room) {
  const maxCombined = maxSpecialRoles(room.players.length)
  const settings = room.settings
  settings.spies = Math.min(settings.spies, maxCombined)
  settings.fools = Math.min(settings.fools, maxCombined - settings.spies)
}

function validateSettings(input: Settings, n: number): Settings {
  ensure(input && typeof input === 'object', 'errorSettings')
  const { seconds, spies, fools, jobs, excluded, pinned } = input
  ensure(Number.isInteger(seconds) && seconds >= 1 && seconds <= 86400, 'errorDuration')
  // A room with one or two members may configure the other options before anyone else joins.
  ensure(Number.isInteger(spies) && spies >= 0 && Number.isInteger(fools) && fools >= 0, 'errorRoleCounts')
  ensure(spies + fools <= maxSpecialRoles(n), 'errorCitizen')
  ensure(spies + fools > 0, 'errorSpecial')
  ensure(typeof jobs === 'boolean', 'errorJobs')
  ensure(Array.isArray(excluded) && excluded.every((id) => byId.has(id)), 'errorExclusions')
  const unique = [...new Set(excluded)]
  ensure(unique.length < places.length, 'errorNoPlaces')
  ensure(pinned === null || (byId.has(pinned) && !unique.includes(pinned)), 'errorPinned')
  return { seconds, spies, fools, jobs, excluded: unique, pinned }
}

function shuffle<T>(values: readonly T[]): T[] {
  const deck = [...values]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

function pick<T>(values: readonly T[]): T {
  return values[randomInt(values.length)]
}

// Deal every job before reshuffling so a short job list never limits the room size.
function jobDeck(placeId: string) {
  const jobs = [...new Set(byId.get(placeId)!.jobs)]
  let remaining: string[] = []
  return () => {
    if (!remaining.length) remaining = shuffle(jobs)
    return remaining.pop()!
  }
}

function start(room: Room, now: number) {
  ensure(room.players.length >= 3, 'errorTooFew')
  const settings = validateSettings(room.settings, room.players.length)
  const pool = places.filter((p) => !settings.excluded.includes(p.id))
  const place = settings.pinned ?? pick(pool).id
  const alternatives = (pool.length === 1 ? places : pool).filter((p) => p.id !== place)
  const falsePlace = pick(alternatives).id
  const realJob = jobDeck(place)
  const falseJob = jobDeck(falsePlace)
  const candidates = room.players.map((p) => p.id)
  const order = shuffle(candidates)
  const spies = order.slice(0, settings.spies)
  const fools = order.slice(settings.spies, settings.spies + settings.fools)
  const cards: Round['cards'] = {}
  for (const [index, id] of order.entries()) {
    if (index < settings.spies) {
      cards[id] = { spy: true }
    } else {
      const misled = index < settings.spies + settings.fools
      cards[id] = { spy: false, place: misled ? falsePlace : place }
      if (settings.jobs) cards[id].job = misled ? falseJob() : realJob()
    }
  }

  room.round = {
    roster: [...room.players],
    place,
    spies,
    fools,
    cards,
    candidates,
    votes: {},
    ballotVersions: {},
    voteRound: 1,
  }
  delete room.lastResult
  room.roundId = randomUUID()
  room.phase = 'countdown'
  room.deadline = now + 3000
}

function toLobby(room: Room) {
  const { settings, round } = room
  if (round?.result) {
    const aiIds = round.roster.filter((p) => p.ai).map((p) => p.id)
    if (aiIds.length && room.roundId) room.lastResult = { roundId: room.roundId, result: round.result, aiIds }
    settings.excluded.push(round.place)
    if (places.length - settings.excluded.length <= 10) settings.excluded = []
  }
  settings.pinned = null
  normalizeCounts(room)
  room.phase = 'lobby'
  room.round = null
  room.roundId = null
  room.deadline = null
}

// A guest may dismiss the results without ending the review for anyone else.
export function roomForPlayer(room: Room, id: string): Room {
  if (room.phase !== 'result' || !room.round?.returned?.includes(id)) return room
  const preview = { ...room, settings: { ...room.settings, excluded: [...room.settings.excluded] } }
  toLobby(preview)
  return preview
}

function beginVote(room: Room) {
  room.phase = 'vote'
  room.deadline = null
}

// Deadlines are absolute. A single request after sleep or restart can cross several boundaries.
export function advance(room: Room, now: number): boolean {
  const previous = room.phase
  while (room.deadline !== null && room.deadline <= now) {
    switch (room.phase) {
      case 'countdown':
        room.phase = 'reveal'
        room.deadline += 5000
        break
      case 'reveal':
        room.phase = 'play'
        room.deadline += room.settings.seconds * 1000
        break
      case 'play':
        beginVote(room)
        break
      case 'result':
        // Persisted rounds from older versions can still have a result deadline.
        room.deadline = null
        return true
      default:
        throw new GameError('errorNoTimer')
    }
  }
  return previous !== room.phase
}

const opposingTeam = (round: Round) => (round.spies.length ? 'spies' : 'fools')

function finish(room: Room, winner: Team, guess?: string) {
  const round = room.round!
  const { place, spies, fools } = round
  round.result = { place, spies, fools, winner, ...(guess ? { guess } : {}) }
  room.phase = 'result'
  room.deadline = null
}

export function removePlayer(room: Room, id: string, _now = Date.now()) {
  ensure(room.hostId !== id, 'errorHostLeaving')
  room.players = room.players.filter((p) => p.id !== id)
  if (room.phase === 'lobby') normalizeCounts(room)
  // Explicit departures never rewrite the roster or change a role that was already dealt.
  if (room.phase === 'guess' && room.round!.caughtId === id) finish(room, 'citizens')
}

function participation(room: Room, round: Round) {
  const voters = Object.keys(round.votes)
  const eligible = new Set(voters)
  for (const { id } of room.players) if (!round.cards[id].spy) eligible.add(id)
  return { submitted: voters.length, eligible: eligible.size }
}

function tally(round: Round) {
  const counts = new Map(round.candidates.map((id) => [id, 0]))
  for (const target of Object.values(round.votes)) {
    if (target === null) continue
    counts.set(target, counts.get(target)! + 1)
  }
  return [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count)
}

function resolveVote(room: Room, confirmed?: boolean) {
  const round = room.round!
  const { submitted, eligible } = participation(room, round)
  ensure(submitted > 0, 'errorNoVotes')
  ensure(submitted === eligible || confirmed === true, 'errorPendingVotes')
  const scores = tally(round)
  const team = opposingTeam(round)
  if (scores[0].count === 0) return finish(room, team)
  const leaders = scores.filter((row) => row.count === scores[0].count)
  if (leaders.length > 1) {
    round.candidates = leaders.map((row) => row.id)
    round.votes = {}
    round.ballotVersions = {}
    round.voteRound++
    return
  }
  const id = leaders[0].id
  round.caughtId = id
  if (!round[team].includes(id)) finish(room, team)
  else if (!room.players.some((player) => player.id === id)) finish(room, 'citizens')
  else room.phase = 'guess'
}

export function act(room: Room, actorId: string, action: GameAction, now: number) {
  ensure(
    room.players.some((p) => p.id === actorId),
    'errorMembership',
  )
  if (action.type !== 'vote' && action.type !== 'guess' && action.type !== 'return_lobby') {
    ensure(actorId === room.hostId, 'errorHost')
  }
  const round = room.round
  switch (action.type) {
    case 'settings':
      ensure(room.phase === 'lobby')
      room.settings = validateSettings(action.settings, room.players.length)
      break
    case 'start':
      ensure(room.phase === 'lobby')
      start(room, now)
      break
    case 'abort':
      ensure(room.phase !== 'lobby')
      toLobby(room)
      break
    case 'return_lobby':
      ensure(room.phase === 'result' && round?.result)
      if (actorId === room.hostId) toLobby(room)
      else if (!round.returned?.includes(actorId)) (round.returned ??= []).push(actorId)
      break
    case 'extend':
      ensure(room.phase === 'play' && room.deadline !== null && room.deadline > now, 'errorExtendPhase')
      ensure(
        Number.isInteger(action.seconds) && action.seconds > 0 && action.seconds <= 86400,
        'errorExtension',
      )
      room.deadline += action.seconds * 1000
      break
    case 'skip':
      ensure(['countdown', 'reveal', 'play'].includes(room.phase))
      beginVote(room)
      break
    case 'vote':
      ensure(room.phase === 'vote' && round && action.voteRound === round.voteRound, 'errorVoteRound')
      ensure(!round.cards[actorId].spy, 'errorSpyVote')
      ensure(action.target === null || round.candidates.includes(action.target), 'errorCandidate')
      round.votes[actorId] = action.target
      round.ballotVersions[actorId] = (round.ballotVersions[actorId] ?? 0) + 1
      break
    case 'next':
      ensure(room.phase === 'vote' && round && action.voteRound === round.voteRound, 'errorVoteRound')
      resolveVote(room, action.confirmed)
      break
    case 'guess':
      ensure(room.phase === 'guess' && round && round.caughtId === actorId, 'errorAccused')
      ensure(byId.has(action.place), 'errorLocation')
      ensure(action.place !== round.cards[actorId].place, 'errorShownPlace')
      finish(room, action.place === round.place ? opposingTeam(round) : 'citizens', action.place)
      break
    default:
      throw new GameError('errorUnknown')
  }
}

// Construct an allowlisted view for each caller. Never send the raw room or individual ballots.
export function viewRoom(room: Room, actorId: string): RoomView {
  const { id, name, hostId, players, phase, roundId, deadline, settings, round } = room
  ensure(
    players.some((player) => player.id === actorId),
    'errorMembership',
  )
  const view: RoomView = {
    id,
    name,
    hostId,
    phase,
    roundId,
    deadline,
    players: round?.roster ?? players,
    settings: round ? { ...settings, excluded: [], pinned: null } : settings,
  }
  if (!round) return view
  if (phase === 'reveal' || phase === 'play') view.card = round.cards[actorId]
  if (phase === 'vote') {
    view.vote = {
      ...participation(room, round),
      abstained: round.votes[actorId] === null,
      voteRound: round.voteRound,
      candidates: [...round.candidates],
      canVote: !round.cards[actorId].spy,
      ballotVersion: round.ballotVersions[actorId] ?? 0,
      mine: round.votes[actorId] ?? null,
    }
  }
  if (round.caughtId) view.caughtId = round.caughtId
  if (phase === 'guess' && round.caughtId === actorId && round.fools.includes(actorId)) {
    view.shownPlace = round.cards[actorId].place
  }
  if (round.result) {
    view.result = round.result
    if (round.fools.includes(actorId)) view.shownPlace = round.cards[actorId].place
  }
  return view
}
