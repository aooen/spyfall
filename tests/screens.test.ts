import { expect, test } from 'bun:test'
import { render } from 'svelte/server'
import { sveltePlugin } from '../scripts/svelte'
import { createRoom, viewRoom } from '../server/engine'
import type { RoomView } from '../shared'

Bun.plugin(sveltePlugin('server'))
const { default: Game } = await import('../client/Game.svelte')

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
