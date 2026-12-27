import { beforeEach, expect, test } from 'bun:test'
import { render } from 'svelte/server'
import { sveltePlugin } from '../scripts/svelte'
import { createRoom, viewRoom } from '../server/engine'
import type { RoomView } from '../shared'

Bun.plugin(sveltePlugin('server'))
const { default: Game } = await import('../client/Game.svelte')
const { default: Lobby } = await import('../client/Lobby.svelte')
const { default: App } = await import('../client/App.svelte')
const { locale } = await import('../client/i18n.svelte')
const { ui } = await import('../client/session.svelte')

test('the GitHub link opens a new tab only on the name screen', () => {
  const href = 'href="https://github.com/aooen/spyfall"'
  const welcome = render(App).body
  expect(welcome).toContain(href)
  expect(welcome.indexOf(href)).toBeGreaterThan(welcome.indexOf('게임 방법'))
  expect(welcome).toContain('target="_blank"')
  const me = { id: 'host', name: 'Sam' }
  try {
    ui.entered = true
    ui.state = { me, now: Date.now(), version: 1, rooms: [] }
    expect(render(App).body).not.toContain(href)
    ui.state.room = { ...viewRoom(createRoom('room', 'Friends', me), me.id), canLeave: true, revision: 1 }
    expect(render(App).body).not.toContain(href)
  } finally {
    ui.entered = false
    ui.state = null
  }
})

beforeEach(() => {
  locale.current = 'ko'
})

test('The language picker and private card follow the selected language', () => {
  const card = { spy: false, place: 'bank', job: '은행원' }
  expect(render(App).body).toContain('플레이어 이름')
  expect(screen({ phase: 'reveal', card, deadline: Date.now() + 5000 })).toContain('은행원')
  locale.current = 'en'
  const welcome = render(App).body
  expect(welcome).toContain('Player name')
  expect(welcome).not.toContain('Please wait')
  expect(welcome).not.toContain('inert=""')
  expect(welcome).toContain('English')
  expect(welcome).toContain('한국어')
  const html = screen({ phase: 'reveal', card, deadline: Date.now() + 5000 })
  expect(html).toContain('Bank')
  expect(html).toContain('Bank teller')
  expect(html).not.toContain('은행원')
})

test('AI 배지는 대기실과 투표에서 해당 참가자 옆에만 표시해요', () => {
  const me = { id: 'human', name: '사람' }
  const lobby = createRoom('id', '모임', me)
  lobby.players.push({ id: 'bot', name: '별이', ai: true })
  const room = { ...viewRoom(lobby, me.id), canLeave: true, revision: 1 }
  const html = render(Lobby, { props: { me, room } }).body
  expect(html.match(/class="ai-badge"/g)).toHaveLength(1)
  const vote = {
    voteRound: 1,
    ballotVersion: 0,
    mine: null,
    canVote: true,
    abstained: false,
    submitted: 0,
    eligible: 1,
    candidates: room.players.map((p) => p.id),
  }
  const ballot = screen({ ...room, phase: 'vote', vote })
  expect(ballot.match(/class="ai-badge"/g)).toHaveLength(1)
  expect(ballot.indexOf('ai-badge')).toBeGreaterThan(ballot.indexOf('별이'))
})

function screen(state: Partial<RoomView>) {
  const players = Array.from({ length: 13 }, (_, i) => ({ id: 'p' + i, name: '참여자' + i }))
  const me = players[1]
  const lobby = createRoom('test', '테스트', players[0])
  lobby.players = players
  const room = {
    ...viewRoom(lobby, me.id),
    roundId: 'round',
    canLeave: false,
    revision: 1,
    ...state,
  }
  return render(Game, { props: { room, me } }).body
}

test('스파이와 시민의 개인 역할 안내에 그림을 표시하지 않아요', () => {
  for (const card of [{ spy: true }, { spy: false, place: 'bank', job: '은행원' }]) {
    const html = screen({ phase: 'reveal', card, deadline: Date.now() + 5000 })
    expect(html).toContain(card.spy ? '스파이' : '은행원')
    expect(html).not.toMatch(/<(img|svg)\b/)
  }
})

test('득표수 없이 후보를 입장 순서대로 보여줘요', () => {
  for (const canVote of [true, false]) {
    const html = screen({
      phase: 'vote',
      vote: {
        voteRound: 1,
        ballotVersion: 0,
        mine: null,
        canVote,
        candidates: ['p0', 'p1', 'p2'],
        submitted: 2,
        eligible: 12,
        abstained: false,
      },
    })
    expect(html.match(/class="ballot/g)).toHaveLength(canVote ? 4 : 3)
    expect(html).toContain('투표 참여')
    expect(html).toContain('2 / 12')
    expect(html.indexOf('참여자0')).toBeLessThan(html.indexOf('참여자1'))
    expect(html).not.toMatch(/vote-icons|\d+표|현재 동점/)
  }
})

test('참여자는 직업 사용 여부를 글자로 확인해요', () => {
  const me = { id: 'guest', name: '참가자' }
  const lobby = createRoom('id', '모임', { id: 'host', name: '방장' })
  lobby.players.push(me)
  for (const jobs of [true, false]) {
    lobby.settings.jobs = jobs
    const room = { ...viewRoom(lobby, me.id), canLeave: true, revision: 1 }
    const html = render(Lobby, { props: { me, room } }).body
    expect(html).not.toContain('role="switch"')
    expect(html).toContain(jobs ? '예' : '아니오')
  }
})

test('바보의 결과에 실제 장소와 개인 카드가 나오고 방장만 대기실로 돌려보낼 수 있어요', () => {
  const result = { spies: ['p0'], fools: ['p1'], winner: 'citizens' as const, place: 'bank' }
  const html = screen({ phase: 'result', result, shownPlace: 'night_club' })
  expect(html).toContain('당신은 바보였습니다')
  expect(html).toContain('나이트 클럽')
  expect(html).toContain('은행')
  expect(html).toContain('대기실로 돌아가기')
  expect(html).not.toContain('방에서 나가기')
  expect(screen({ phase: 'result', result, hostId: 'p1' })).toContain('대기실로 돌아가기')
})

test('대기실의 설명은 스파이만, 혼합, 바보만 세 가지로 나뉘어요', () => {
  const me = { id: 'p1', name: '방장' }
  const room = { ...viewRoom(createRoom('id', '모임', me), me.id), canLeave: true, revision: 1 }
  function lobby(spies: number, fools: number) {
    room.settings = { ...room.settings, spies, fools }
    return render(Lobby, { props: { me, room } }).body
  }
  const spy = '스파이는 장소를 모르며, 최대한 들키지 않고 장소를 알아내야 합니다.'
  expect(lobby(1, 0)).toContain(spy)
  expect(lobby(1, 0)).not.toContain('바보는 장소')
  expect(lobby(1, 2)).toContain(spy + ' 바보는 장소를 잘못 알고 있습니다.')
  expect(lobby(0, 1)).toContain(
    '바보는 장소를 잘못 알고 있습니다. 투표로 지목되지 않거나 원래 장소를 알아내야 승리합니다.',
  )
})

test('스파이와 바보가 절반을 넘을 때만 모두에게 노란 경고를 보여줘요', () => {
  const host = { id: 'p0', name: '방장' }
  const lobby = createRoom('id', '모임', host)
  for (let i = 1; i < 6; i++) lobby.players.push({ id: 'p' + i, name: '참여자' + i })
  for (const me of [host, lobby.players[1]]) {
    for (const [spies, fools] of [
      [1, 0],
      [2, 1],
      [2, 2],
      [5, 0],
      [0, 5],
    ]) {
      lobby.settings = { ...lobby.settings, spies, fools }
      const room = { ...viewRoom(lobby, me.id), canLeave: true, revision: 1 }
      const html = render(Lobby, { props: { me, room } }).body
      expect(/<p[^>]*text-gold[^>]*>[^<]*게임 밸런스/.test(html)).toBe(spies + fools > 3)
    }
  }
})

test('지목된 바보의 기존 장소는 취소선으로 제외하고 우승 효과는 이긴 팀에만 보여요', () => {
  const settings = { ...createRoom('id', '모임', { id: 'p0', name: '방장' }).settings, spies: 0, fools: 1 }
  const html = screen({ settings, phase: 'guess', caughtId: 'p1', shownPlace: 'bank' })
  expect(html).toContain('바보였습니다')
  expect(html).not.toContain('스파이')
  const button = html.match(/<button[^>]*aria-label="은행 · 내 카드 장소 제외"[^>]*>/)?.[0] ?? ''
  expect(button).toContain('disabled')
  expect(button).toContain('struck')
  const result = { spies: [], fools: ['p1'], winner: 'fools' as const, place: 'airplane' }
  const won = screen({ settings, phase: 'result', result, caughtId: 'p1' })
  expect(won).toContain('바보 팀 우승!')
  expect(won).toContain('confetti')
  expect(screen({ settings, phase: 'result', result: { ...result, winner: 'citizens' } })).not.toContain(
    'confetti',
  )
})

test('장소는 한 그리드에서 제목을 눌러 메모해요', () => {
  const html = screen({ phase: 'play', card: { spy: true } })
  expect(html.match(/class="note"/g)).toHaveLength(52)
  expect(html).toContain('굵게 → 취소선 → 해제')
})
