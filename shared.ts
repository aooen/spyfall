import catalog from './assets/places.json'

export const gameRules = [
  { title: '같은 방에 모여요', text: '3명 이상이 같은 방에 참여해요. 방장이 설정을 정하고 게임을 시작해요.' },
  {
    title: '역할을 혼자 확인해요',
    text: '시민은 장소를 알고 스파이는 몰라요. 바보는 시민으로 안내받지만 다른 장소를 보는 시민 팀이에요.',
  },
  {
    title: '말로 질문을 주고받아요',
    text: '장소를 직접 말하지 않고 상대가 같은 장소에 있는지 추리해요. 스파이는 정체를 숨기고 장소를 알아내세요.',
  },
  {
    title: '익명 투표로 스파이를 찾아요',
    text: '스파이를 제외한 모두가 투표하거나 기권해요. 마감 전까지 바꿀 수 있어요. 공동 1위끼리 재투표하고, 아무도 지목되지 않으면 스파이 팀이 이겨요.',
  },
  {
    title: '마지막 추측으로 승부를 가려요',
    text: '지목된 스파이가 장소를 틀려야 시민 팀이 이겨요. 장소를 맞히거나 다른 사람이 지목되면 스파이 팀이 이겨요.',
  },
] as const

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
  result?: { spies: string[]; fools: string[]; winner: 'spies' | 'citizens'; place: string; guess?: string }
}

export function resultRole(result: NonNullable<RoomView['result']>, id: string) {
  const myRole = result.fools.includes(id) ? 'fool' : result.spies.includes(id) ? 'spy' : 'citizen'
  const roleMessage = {
    fool: '당신은 바보였습니다. 시민 팀이지만 다른 장소를 안내받았습니다.',
    spy: '당신은 스파이였습니다.',
    citizen: '당신은 시민이었습니다.',
  }[myRole]
  return { myRole, roleMessage }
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
