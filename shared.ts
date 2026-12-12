import catalog from './assets/places.json'

export const places: { id: string; name: string; jobs: string[] }[] = catalog
export type Player = { id: string; name: string }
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
  | { type: 'start' | 'abort' | 'skip' }
  | { type: 'vote'; target: string; voteRound: number }
  | { type: 'next'; voteRound: number }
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
    tally: { id: string; count: number }[]
    canVote: boolean
    mine: string | null
  }
  caughtId?: string
  result?: { spies: string[]; fools: string[]; winner: 'spies' | 'citizens'; place: string; guess?: string }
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
