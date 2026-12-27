import catalog from './assets/ko.json'

export const places: { id: string; name: string; jobs: string[] }[] = catalog
// Spyfall 2 IDs from adrianocola/spyfall, app/consts.js (DEFAULT_LOCATIONS).
export const expansionIds = [
  'amusement_park',
  'art_museum',
  'candy_factory',
  'cat_show',
  'cemetery',
  'coal_mine',
  'construction_site',
  'gaming_convention',
  'gas_station',
  'harbor_docks',
  'ice_hockey_stadium',
  'jail',
  'jazz_club',
  'library',
  'night_club',
  'race_track',
  'retirement_home',
  'rock_concert',
  'sightseeing_bus',
  'stadium',
  'subway',
  'the_un',
  'vineyard',
  'wedding',
  'zoo',
]
export type Player = { id: string; name: string; ai?: true }
export type Team = 'spies' | 'fools' | 'citizens'
export function maxSpecialRoles(players: number) {
  // Keep the default single role while waiting for more players to join.
  return Math.max(1, players - 1)
}
export type Phase = 'lobby' | 'countdown' | 'reveal' | 'play' | 'vote' | 'guess' | 'result'
export interface Settings {
  seconds: number
  spies: number
  fools: number
  jobs: boolean
  pinned: string | null
  excluded: string[]
}
export type GameAction =
  | { type: 'settings'; settings: Settings }
  | { type: 'start' | 'abort' | 'skip' | 'return_lobby' }
  | { type: 'extend'; seconds: number }
  | { type: 'vote'; target: string | null; voteRound: number }
  | { type: 'next'; voteRound: number; confirmed?: boolean }
  | { type: 'guess'; place: string }

export type RoomView = {
  id: string
  name: string
  hostId: string
  players: Player[]
  settings: Settings
  phase: Phase
  roundId: string | null
  deadline: number | null
  card?: { spy: boolean; place?: string; job?: string }
  vote?: {
    voteRound: number
    ballotVersion: number
    candidates: string[]
    submitted: number
    eligible: number
    abstained: boolean
    canVote: boolean
    mine: string | null
  }
  caughtId?: string
  shownPlace?: string
  result?: { spies: string[]; fools: string[]; winner: Team; place: string; guess?: string }
}

export function resultRole(result: NonNullable<RoomView['result']>, id: string) {
  const myRole = result.fools.includes(id) ? 'fool' : result.spies.includes(id) ? 'spy' : 'citizen'
  const myTeam: Team =
    myRole === 'spy' ? 'spies' : myRole === 'fool' && !result.spies.length ? 'fools' : 'citizens'
  return { myRole, myTeam } as const
}

export type Summary = { id: string; name: string; host: string; count: number }
export type State = {
  now: number
  version: number
  me: Player | null
  rooms?: Summary[]
  room?: RoomView & { canLeave: boolean; revision: number }
}
export type Action =
  | { type: 'name'; name: string }
  | { type: 'create'; name: string }
  | { type: 'join'; id: string }
  | { type: 'leave' }
  | { type: 'kick'; target: string }
  | GameAction

export type Command = {
  key: string
  revision?: number
  ballotVersion?: number
  roomId: string | null
  roundId: string | null
  phase: Phase | null
  action: Action
}
