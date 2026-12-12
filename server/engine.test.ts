import { expect, test } from 'bun:test'
import { expansionIds, places, resultRole, type Settings } from '../shared'
import { act, advance, createRoom, removePlayer, viewRoom, type Room } from './engine'

const location = 'airplane'
const elsewhere = places[1].id

function lobby(size = 13) {
  const players = Array.from({ length: size }, (_, i) => ({ id: 'p' + i, name: '참여자' + i }))
  const room = createRoom('room', '즐거운 모임', players[0])
  room.players.push(...players.slice(1))
  return room
}

function configure(room: Room, change: Partial<Settings>) {
  act(room, room.hostId, { type: 'settings', settings: { ...room.settings, ...change } }, 0)
}

function voting() {
  const room = lobby()
  configure(room, { spies: 3, fools: 2, pinned: location })
  act(room, room.hostId, { type: 'start' }, 0)
  act(room, room.hostId, { type: 'skip' }, 1000)
  const { spies, fools, cards } = room.round!
  const citizens = Object.keys(cards).filter((id) => !cards[id].spy && !fools.includes(id))
  return { room, spies, fools, citizens }
}

function vote(room: Room, voter: string, target: string | null, voteRound = 1) {
  act(room, voter, { type: 'vote', target, voteRound }, 2000)
}

function next(room: Room, voteRound = 1) {
  act(room, room.hostId, { type: 'next', voteRound, confirmed: true }, 3000)
}

test('방장만 설정과 진행을 관리하고 일반 퇴장으로 방장 권한이 이전되지 않아요', () => {
  const room = lobby(2)
  expect(() => act(room, 'p0', { type: 'start' }, 0)).toThrow()
  expect(() => viewRoom(room, 'unknown')).toThrow()
  expect(() => act(room, 'p1', { type: 'settings', settings: room.settings }, 0)).toThrow()
  room.players.push({ id: 'p2', name: '새 참여자' }, { id: 'p3', name: '다음 참여자' })
  expect(() => act(room, 'p1', { type: 'start' }, 0)).toThrow()
  expect(() => removePlayer(room, 'p0')).toThrow()
  removePlayer(room, 'p1')
  expect(room.hostId).toBe('p0')
  act(room, 'p0', { type: 'start' }, 0)
  expect(() => act(room, 'p2', { type: 'skip' }, 0)).toThrow()
  expect(() => act(room, 'p2', { type: 'abort' }, 0)).toThrow()
  expect(() => configure(room, { jobs: false })).toThrow()
  act(room, 'p0', { type: 'abort' }, 0)
  expect(room.phase).toBe('lobby')
  expect(room.settings.excluded).toEqual(expansionIds)
})

test('인원별 역할 비율, 정수 제한, 지도 선택 규칙을 서버에서 검사해요', () => {
  const room = lobby(12)
  for (const invalid of [
    { spies: 12 },
    { spies: 0 },
    { spies: 1.5 },
    { spies: -1, fools: 2 },
    { spies: 4, fools: 8 },
    { fools: -1 },
    { seconds: 0 },
    { seconds: 86401 },
    { seconds: NaN },
    { seconds: 1.5 },
    { pinned: 'missing' },
    { excluded: ['missing'] },
    { excluded: places.map((p) => p.id) },
    { excluded: [location], pinned: location },
  ])
    expect(() => configure(room, invalid)).toThrow()
  configure(room, { spies: 3, fools: 3 })
  configure(room, { spies: 1, fools: 5 })
  configure(room, { spies: 0, fools: 6 })
  configure(room, { spies: 8, fools: 3, seconds: 86400 })
  removePlayer(room, 'p11')
  expect(room.settings).toMatchObject({ spies: 8, fools: 2 })
  for (let i = 10; i >= 8; i--) removePlayer(room, 'p' + i)
  expect(room.settings).toMatchObject({ spies: 7, fools: 0 })
})

test('13명 중 시민 한 명을 남기는 모든 스파이와 바보 조합으로 시작할 수 있어요', () => {
  for (let spies = 0; spies <= 12; spies++) {
    const room = lobby(13)
    const fools = 12 - spies
    configure(room, { spies, fools })
    expect(() => configure(room, { fools: fools + 1 })).toThrow()
    act(room, room.hostId, { type: 'start' }, 0)
    expect(room.round!.spies).toHaveLength(spies)
    expect(room.round!.fools).toHaveLength(fools)
    const citizens = room.players.filter(
      (p) => !room.round!.spies.includes(p.id) && !room.round!.fools.includes(p.id),
    )
    expect(citizens).toHaveLength(1)
    expect(room.round!.cards[citizens[0].id].place).toBe(room.round!.place)
  }
})

test('바보는 52곳 각각을 단독 선택해도 항상 다른 장소를 받고 정체는 공개되지 않아요', () => {
  for (const place of places) {
    const room = lobby(3)
    configure(room, {
      spies: 0,
      fools: 1,
      excluded: places.filter((p) => p.id !== place.id).map((p) => p.id),
    })
    act(room, room.hostId, { type: 'start' }, 0)
    advance(room, 8000)
    const { fools, place: answer } = room.round!
    expect(answer).toBe(place.id)
    const view = viewRoom(room, fools[0])
    expect(view.card).toEqual({ spy: false, place: expect.any(String) })
    expect(view.card!.place).not.toBe(answer)
    expect(places.find((p) => p.id === view.card!.place)?.name).not.toBe(place.name)
    expect(view.shownPlace).toBeUndefined()
  }
})

test('바보 팀은 지목을 피하거나 정답을 맞히면 이기고, 오답이면 시민이 이겨요', () => {
  for (const scenario of ['citizen', 'abstain', 'right', 'wrong']) {
    const room = lobby(6)
    configure(room, { spies: 0, fools: 2, pinned: location })
    act(room, room.hostId, { type: 'start' }, 0)
    act(room, room.hostId, { type: 'skip' }, 1000)
    const { fools, cards } = room.round!
    const [caught, other] = fools
    const citizen = room.players.find((p) => !fools.includes(p.id))!.id
    expect(viewRoom(room, caught).vote).toMatchObject({ canVote: true, eligible: 6 })
    vote(room, other, scenario === 'citizen' ? citizen : scenario === 'abstain' ? null : caught)
    next(room)
    if (scenario === 'right' || scenario === 'wrong') {
      const shown = cards[caught].place!
      expect(viewRoom(room, caught)).toMatchObject({ phase: 'guess', caughtId: caught, shownPlace: shown })
      expect(viewRoom(room, other).shownPlace).toBeUndefined()
      expect(() => act(room, other, { type: 'guess', place: location }, 4000)).toThrow()
      expect(() => act(room, caught, { type: 'guess', place: shown }, 4000)).toThrow()
      const wrong = places.find((p) => p.id !== location && p.id !== shown)!.id
      act(room, caught, { type: 'guess', place: scenario === 'right' ? location : wrong }, 4000)
    }
    const result = viewRoom(room, other).result!
    expect(result.winner).toBe(scenario === 'wrong' ? 'citizens' : 'fools')
    expect(resultRole(result, other).myTeam).toBe('fools')
    expect(resultRole(result, citizen).myTeam).toBe('citizens')
  }
})

test('바보가 더 많아도 스파이가 있으면 바보는 시민 팀이에요', () => {
  const room = lobby(6)
  configure(room, { spies: 1, fools: 2 })
  act(room, room.hostId, { type: 'start' }, 0)
  act(room, room.hostId, { type: 'skip' }, 1000)
  const [a, b] = room.round!.fools
  vote(room, a, b)
  next(room)
  const result = viewRoom(room, a).result!
  expect(result.winner).toBe('spies')
  expect(resultRole(result, b).myTeam).toBe('citizens')
})

test('13명에게 역할을 배분하고 스파이와 바보에게 정답을 보내지 않아요', () => {
  const room = lobby()
  configure(room, { pinned: location, excluded: [elsewhere], spies: 4, fools: 2, jobs: true })
  act(room, room.hostId, { type: 'start' }, 0)
  const { spies, fools } = room.round!
  expect(spies).toHaveLength(4)
  expect(fools).toHaveLength(2)
  expect(new Set([...spies, ...fools]).size).toBe(6)
  advance(room, 3000)
  for (const { id } of room.players) {
    const view = viewRoom(room, id)
    expect(view.settings.pinned).toBeNull()
    expect(view.settings.excluded).toEqual([])
    expect(view).not.toHaveProperty('round')
    expect(view).not.toHaveProperty('result')
    if (spies.includes(id)) {
      expect(view.card).toEqual({ spy: true })
    } else {
      const card = view.card!
      expect(card.spy).toBe(false)
      expect(card).not.toHaveProperty('fool')
      expect(card.place === location).toBe(!fools.includes(id))
      expect(card.place).not.toBe(elsewhere)
      expect(places.find((p) => p.id === card.place)!.jobs).toContain(card.job!)
    }
  }
})

test('참여자가 직업 목록보다 많으면 직업을 한 바퀴씩 섞어서 다시 나눠요', () => {
  const room = lobby(101)
  configure(room, { pinned: location, spies: 1, jobs: true })
  act(room, room.hostId, { type: 'start' }, 0)
  advance(room, 8000)
  const jobs = room.players.map(({ id }) => viewRoom(room, id).card!.job).filter(Boolean)
  const expected = new Set(places.find((p) => p.id === location)!.jobs)
  expect(jobs).toHaveLength(100)
  expect(new Set(jobs)).toEqual(expected)
  for (const job of expected)
    expect(jobs.filter((j) => j === job).length).toBeGreaterThanOrEqual(Math.floor(100 / expected.size))
})

test('3초 카운트다운과 5초 카드 공개 후 기기 수면 및 서버 재시작을 거쳐도 같은 시각에 투표로 넘어가요', () => {
  const room = lobby()
  configure(room, { seconds: 19, jobs: false, pinned: location })
  act(room, room.hostId, { type: 'start' }, 500)
  const backup = JSON.stringify(room)
  expect(advance(room, 3499)).toBe(false)
  expect(viewRoom(room, room.hostId).card).toBeUndefined()
  expect(advance(room, 3500)).toBe(true)
  expect(room.phase).toBe('reveal')
  const card = viewRoom(room, room.hostId).card
  expect(card).not.toHaveProperty('job')
  expect(advance(room, 8499)).toBe(false)
  expect(advance(room, 8500)).toBe(true)
  expect(viewRoom(room, room.hostId)).toMatchObject({ phase: 'play', deadline: 27500, card })
  expect(advance(room, 27499)).toBe(false)
  expect(advance(room, 27500)).toBe(true)
  expect(room.phase).toBe('vote')
  const restored = JSON.parse(backup)
  expect(advance(restored, 300000)).toBe(true)
  expect(restored).toEqual(room)
  expect(advance(restored, 1200000)).toBe(false)
})

test('바보는 시민처럼 투표할 수 있고, 득표수와 순위는 공개하지 않아요', () => {
  const { room, spies, citizens, fools } = voting()
  expect(() => next(room)).toThrow()
  expect(() => vote(room, spies[0], citizens[1])).toThrow()
  expect(() => vote(room, citizens[0], 'unknown')).toThrow()
  vote(room, fools[0], citizens[0])
  vote(room, citizens[0], spies[1])
  vote(room, fools[0], spies[1])
  const observer = viewRoom(room, spies[0]).vote!
  expect(observer).toEqual({
    voteRound: 1,
    ballotVersion: 0,
    candidates: room.players.map((p) => p.id),
    mine: null,
    canVote: false,
    submitted: 2,
    eligible: 10,
    abstained: false,
  })
  expect(viewRoom(room, fools[0]).vote).toMatchObject({ mine: spies[1], canVote: true })
  expect(viewRoom(room, citizens[1]).vote).toMatchObject({ mine: null, canVote: true })
  expect(() => act(room, 'p1', { type: 'next', voteRound: 1 }, 3000)).toThrow()
})

test('공동 1위만 재투표 후보로 남기고 이전의 지연된 투표와 진행 요청을 무시해요', () => {
  const { room, spies, citizens, fools } = voting()
  vote(room, citizens[0], spies[1])
  vote(room, citizens[1], fools[0])
  next(room)
  const current = viewRoom(room, citizens[0]).vote!
  expect(current.voteRound).toBe(2)
  expect(current).toMatchObject({ mine: null, submitted: 0, eligible: 10, abstained: false })
  expect(new Set(current.candidates)).toEqual(new Set([spies[1], fools[0]]))
  expect(() => vote(room, citizens[1], spies[1])).toThrow()
  expect(() => vote(room, citizens[1], citizens[0], 2)).toThrow()
  vote(room, citizens[1], fools[0], 2)
  expect(() => next(room)).toThrow()
  next(room, 2)
  expect(viewRoom(room, citizens[0]).result).toEqual({ winner: 'spies', place: location, fools, spies })
})

for (const correct of [true, false]) {
  test(
    '지목된 스파이 한 명만 추측하고 ' + (correct ? '정답이면 스파이 팀이' : '오답이면 시민 팀이') + ' 이겨요',
    () => {
      const { room, spies, citizens, fools } = voting()
      vote(room, citizens[0], spies[0])
      next(room)
      expect(viewRoom(room, spies[0])).toMatchObject({ phase: 'guess', caughtId: spies[0] })
      expect(viewRoom(room, spies[0]).result).toBeUndefined()
      expect(() => vote(room, citizens[0], spies[1])).toThrow()
      const guess = correct ? location : elsewhere
      const action = { type: 'guess' as const, place: guess }
      expect(() => act(room, spies[1], action, 4000)).toThrow()
      expect(() => act(room, spies[0], { type: 'guess', place: 'missing' }, 4000)).toThrow()
      act(room, spies[0], action, 4000)
      expect(() => act(room, spies[0], action, 4001)).toThrow()
      expect(viewRoom(room, fools[0]).result).toEqual({
        winner: correct ? 'spies' : 'citizens',
        place: location,
        guess,
        spies,
        fools,
      })
      expect(advance(room, 18999)).toBe(false)
      expect(advance(room, 9999999)).toBe(false)
      expect(room.phase).toBe('result')
      expect(room.deadline).toBeNull()
      expect(viewRoom(room, fools[0]).shownPlace).toBe(room.round!.cards[fools[0]].place)
      expect(viewRoom(room, spies[0]).shownPlace).toBeUndefined()
      expect(() => act(room, 'p1', { type: 'abort' }, 9999999)).toThrow()
      act(room, room.hostId, { type: 'abort' }, 9999999)
      expect(room.phase).toBe('lobby')
      expect(room.settings).toMatchObject({ pinned: null, excluded: [...expansionIds, location] })
      expect(room.round).toBeNull()
      expect(room.roundId).toBeNull()
    },
  )
}

test('12곳에서 두 판을 마치면 11곳은 유지하고 10곳이 되는 시점에 전체 선택해요', () => {
  const room = lobby()
  configure(room, { excluded: places.slice(12).map((p) => p.id) })
  for (const remaining of [11, places.length]) {
    act(room, room.hostId, { type: 'start' }, 0)
    const { cards, place } = room.round!
    expect(room.settings.excluded).not.toContain(place)
    const voter = room.players.find((p) => !cards[p.id].spy)!
    act(room, room.hostId, { type: 'skip' }, 1000)
    vote(room, voter.id, voter.id)
    next(room)
    act(room, room.hostId, { type: 'abort' }, 5000)
    expect(places.length - room.settings.excluded.length).toBe(remaining)
  }
})

test('한 곳만 직접 선택해도 해당 장소에서 플레이한 뒤 전체 선택으로 돌아가요', () => {
  const room = lobby()
  configure(room, { excluded: places.filter((p) => p.id !== location).map((p) => p.id), spies: 2, fools: 1 })
  act(room, room.hostId, { type: 'start' }, 0)
  expect(room.round!.place).toBe(location)
  const fool = room.round!.fools[0]
  expect(room.round!.cards[fool].place).not.toBe(location)
  act(room, room.hostId, { type: 'skip' }, 1000)
  vote(room, fool, fool)
  next(room)
  act(room, room.hostId, { type: 'abort' }, 5000)
  expect(room.settings.excluded).toEqual([])
  configure(room, { excluded: [], pinned: location })
  act(room, room.hostId, { type: 'start' }, 6000)
  expect(room.round!.place).toBe(location)
})

test('스파이가 직접 퇴장한 경우에도 기존 역할과 명단을 유지하며 추측 화면에서 멈추지 않아요', () => {
  for (const before of [true, false]) {
    const { room, spies, citizens } = voting()
    const accused = spies.find((id) => id !== room.hostId)!
    vote(room, citizens[0], accused)
    if (before) removePlayer(room, accused, 2500)
    next(room)
    if (!before) removePlayer(room, accused, 3500)
    expect(room.players).toHaveLength(12)
    expect(() => viewRoom(room, accused)).toThrow()
    const result = viewRoom(room, room.hostId)
    expect(result.players).toHaveLength(13)
    expect(result.result).toMatchObject({ spies, winner: 'citizens' })
    act(room, room.hostId, { type: 'abort' }, 20000)
    expect(viewRoom(room, room.hostId).players).toHaveLength(12)
  }
})

test('직업은 기본으로 꺼져 있고 방장만 추리 시간을 연장할 수 있어요', () => {
  const room = lobby()
  expect(room.settings.jobs).toBe(false)
  const extend = (seconds: number, actor = room.hostId) => act(room, actor, { type: 'extend', seconds }, 9000)
  act(room, room.hostId, { type: 'start' }, 0)
  expect(() => extend(60)).toThrow()
  advance(room, 9000)
  const end = room.deadline!
  expect(() => extend(60, 'p1')).toThrow()
  for (const seconds of [-1, 0, 1.5, 86401]) expect(() => extend(seconds)).toThrow()
  extend(30)
  extend(60)
  expect(viewRoom(room, 'p2').deadline).toBe(end + 90000)
  expect(room.settings.seconds).toBe(480)
  expect(advance(room, end)).toBe(false)
  expect(advance(room, end + 90000)).toBe(true)
  expect(() => extend(60)).toThrow()
})

test('새 방은 기본판 27곳만 사용하고 확장팩은 선택할 수 있어요', () => {
  const room = lobby()
  expect(new Set(expansionIds).size).toBe(25)
  expect(places.filter((p) => !room.settings.excluded.includes(p.id))).toHaveLength(27)
  expect(room.settings.excluded).toContain('jail')
  expect(room.settings.excluded).not.toContain('bank')
  configure(room, { excluded: [], pinned: 'jail' })
  act(room, room.hostId, { type: 'start' }, 0)
  expect(room.round?.place).toBe('jail')
})

test('기권과 지목을 오가도 참여는 한 번만 집계하고 전원 응답 전에는 확인이 필요해요', () => {
  const { room, citizens, spies, fools } = voting()
  const voter = citizens[0]
  const close = () => act(room, room.hostId, { type: 'next', voteRound: 1 }, 3000)
  expect(() => vote(room, spies[0], null)).toThrow()
  vote(room, voter, null)
  expect(viewRoom(room, voter).vote).toMatchObject({ abstained: true, mine: null, submitted: 1 })
  expect(viewRoom(room, spies[0]).vote).toMatchObject({ abstained: false, mine: null, submitted: 1 })
  vote(room, voter, spies[0])
  expect(viewRoom(room, voter).vote).toMatchObject({ abstained: false, mine: spies[0], submitted: 1 })
  vote(room, voter, null)
  expect(close).toThrow()
  for (const id of [...citizens.slice(1), ...fools]) vote(room, id, null)
  expect(viewRoom(room, spies[0]).vote).toMatchObject({ submitted: 10, eligible: 10 })
  close()
  expect(room.round?.result?.winner).toBe('spies')
  expect(room.round?.caughtId).toBeUndefined()
})
