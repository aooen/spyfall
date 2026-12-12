import { expect, test } from 'bun:test'
import { render } from 'svelte/server'
import { sveltePlugin } from '../scripts/svelte'
import { createRoom, viewRoom } from '../server/engine'
import type { RoomView } from '../shared'

Bun.plugin(sveltePlugin('server'))
const { default: Game } = await import('../client/Game.svelte')
const { default: Lobby } = await import('../client/Lobby.svelte')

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
    tally: room.players.map((p) => ({ id: p.id, count: 0 })),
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

test('익명 투표에서 득표마다 사람 아이콘 하나를 표시하고 읽기용 득표수를 제공해요', () => {
  for (const canVote of [true, false]) {
    const tally = [
      { id: 'p0', count: 10 },
      { id: 'p1', count: 1 },
      { id: 'p2', count: 0 },
    ]
    const html = screen({
      phase: 'vote',
      vote: { voteRound: 1, ballotVersion: 0, mine: null, canVote, tally },
    })
    const rows = html.split('class="vote-icons"').slice(1)
    expect(rows).toHaveLength(tally.length)
    for (const [i, { count }] of tally.entries()) {
      const icons = rows[i].split('</span>')[0]
      expect(icons.match(/<svg\b/g) ?? []).toHaveLength(count)
      expect(html).toContain('class="sr-only">' + count + '표')
    }
  }
})
