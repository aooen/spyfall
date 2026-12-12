<script lang="ts">
  import { untrack } from 'svelte'
  import Check from '@lucide/svelte/icons/check'
  import X from '@lucide/svelte/icons/x'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import MapPin from '@lucide/svelte/icons/map-pin'
  import Users from '@lucide/svelte/icons/users'
  import UserRound from '@lucide/svelte/icons/user-round'
  import Eye from '@lucide/svelte/icons/eye'
  import Ellipsis from '@lucide/svelte/icons/ellipsis'
  import Trophy from '@lucide/svelte/icons/trophy'
  import Timer from '@lucide/svelte/icons/timer'
  import { places, type Player } from '../shared'
  import { clock, send, ui, notify, placeName, type Joined } from './session.svelte'
  import Modal from './Modal.svelte'
  import Confirm from './Confirm.svelte'

  let { room, me }: { room: Joined; me: Player } = $props()
  const host = $derived(room.hostId === me.id)
  const phase = $derived(room.phase)
  const remaining = $derived(Math.max(0, Math.ceil(((room.deadline ?? ui.now) - ui.now) / 1000)))
  const vote = $derived(room.vote)
  const voteRound = $derived(vote?.voteRound)
  const result = $derived(room.result)
  const card = $derived(room.card)
  const canSkip = $derived(['countdown', 'reveal', 'play'].includes(phase))
  const roster = $derived(new Map(room.players.map((p) => [p.id, p])))
  const playerName = (id: string) => roster.get(id)?.name
  const caught = $derived(room.caughtId && playerName(room.caughtId))
  const tied = $derived(vote && vote.tally[0].count > 0 && vote.tally[0].count === vote.tally[1]?.count)
  const parts = {
    lobby: '대기실',
    countdown: '게임 준비',
    reveal: '역할 확인',
    play: '추리 시간',
    vote: '익명 투표',
    guess: '최후의 추측',
    result: '게임 결과',
  }
  let modal = $state<'manage' | 'skip' | 'abort' | 'guess' | 'leave' | 'next' | 'card' | null>(null)
  let guess = $state('')
  const close = () => (modal = null)

  type Notes = { round: string | null; tab: 'map' | 'people'; marks: Record<string, 'yes' | 'no'> }
  function savedNotes(): Notes {
    try {
      const stored = JSON.parse(localStorage.getItem('spyfall.notes') ?? 'null')
      if (stored?.round === room.roundId) return stored
    } catch {
      /* Use a fresh memo when the previously stored one is unreadable. */
    }
    return { round: room.roundId, tab: 'map', marks: {} }
  }
  let notes = $state<Notes>(untrack(savedNotes))
  const mapTab = $derived(notes.tab === 'map')
  const showMarks = $derived(!mapTab || card?.spy)
  function mark(id: string, kind: 'yes' | 'no') {
    if (notes.marks[id] === kind) delete notes.marks[id]
    else notes.marks[id] = kind
  }
  function tab(value: Notes['tab']) {
    notes.tab = value
    window.scrollTo(0, 0)
  }
  $effect(() => {
    const data = JSON.stringify(notes)
    try {
      localStorage.setItem('spyfall.notes', data)
    } catch {
      notify('이 기기에 메모를 저장할 수 없어요.')
    }
  })
  $effect(() => {
    // Stale confirmation dialogs must not apply to another phase or runoff.
    void phase
    void voteRound
    close()
  })
  $effect(() => {
    if (ui.covering) close()
  })
</script>

{#snippet identity()}
  {#if card?.spy}
    <h1>당신은 <em>스파이</em>입니다.</h1>
    <p>사람들에게 의심을 사지 않고<br />'이 장소'가 어디인지 알아내세요.</p>
  {:else if card}
    <h1>당신은 <em>시민</em>입니다.</h1>
    <p>이곳은 <b>'{placeName(card.place)}'</b>입니다.</p>
    {#if card.job}<p>당신의 직업은 <b>'{card.job}'</b>입니다.</p>{/if}
  {/if}
{/snippet}

{#snippet memo(id: string, name: string)}
  <div class="flex shrink-0 gap-2">
    <button
      class="mark yes"
      aria-label={name + ' 체크'}
      aria-pressed={notes.marks[id] === 'yes'}
      onclick={() => mark(id, 'yes')}
    >
      <Check size={20} />
    </button>
    <button
      class="mark no"
      aria-label={name + ' X'}
      aria-pressed={notes.marks[id] === 'no'}
      onclick={() => mark(id, 'no')}
    >
      <X size={20} />
    </button>
  </div>
{/snippet}

<div class="game" class:paper={phase === 'play' || phase === 'vote' || phase === 'guess'}>
  <header class="game-top">
    <div class="game-bar">
      <div>
        {#if room.canLeave}
          <button class="game-link" onclick={() => (modal = 'leave')}>나가기</button>
        {:else if phase === 'play'}
          <button class="game-link" onclick={() => (modal = 'card')}><Eye size={18} />내 카드</button>
        {/if}
      </div>
      <b>
        {#if phase === 'play'}<Timer size={21} />{clock(remaining)}{:else}{parts[phase]}{/if}
      </b>
      <div class="justify-self-end">
        {#if host}
          <button aria-label="게임 관리" class="icon-button" onclick={() => (modal = 'manage')}>
            <Ellipsis />
          </button>
        {:else if room.canLeave && phase === 'play'}
          <button class="game-link" onclick={() => (modal = 'card')}>내 카드</button>
        {/if}
      </div>
    </div>
    {#if phase === 'play'}
      <nav class="tabs flex">
        <button class:chosen={mapTab} onclick={() => tab('map')}><MapPin size={18} />장소 목록</button>
        <button class:chosen={!mapTab} onclick={() => tab('people')}><Users size={18} />참여자</button>
      </nav>
    {/if}
  </header>

  {#if phase === 'countdown' || phase === 'reveal'}
    <main class="reveal flex flex-col items-center justify-center text-center">
      {#if phase === 'countdown'}
        <p class="secondary">나만 볼 수 있도록 화면을 가려 주세요</p>
        {#key remaining}<strong class="countdown">{remaining || 1}</strong>{/key}
      {:else if remaining}
        <div class="card-text">{@render identity()}</div>
        <div class="mt-12 text-sm text-slate-400">{remaining}초 뒤 추리를 시작해요</div>
      {/if}
    </main>
  {:else if phase === 'play'}
    <main class="play-list">
      {#if showMarks}
        <p class="tip">✓ 또는 X를 눌러 나만의 메모를 남기세요. 같은 표시를 다시 누르면 지워져요.</p>
      {:else}
        <p class="tip">내 장소는 굵은 글씨로 표시돼요. 참여자 탭에서 나만의 메모를 남길 수 있어요.</p>
      {/if}
      {#each mapTab ? places : room.players as item (item.id)}
        <div class="play-row" class:location={mapTab} class:actual={item.id === card?.place}>
          <span>
            {item.name}{#if item.id === me.id}
              (나){/if}
            {#if !mapTab && roster.get(item.id)?.ai}<span class="ai-badge ml-2">AI</span>{/if}
          </span>
          {#if showMarks}{@render memo(item.id, item.name)}{/if}
        </div>
      {/each}
    </main>
  {:else if phase === 'vote' && vote}
    <main class="play-list pt-7">
      <h1>{vote.voteRound > 1 ? '공동 1위 재투표' : '누가 스파이일까요?'}</h1>
      <p class="my-3 text-[15px] text-slate-600">
        스파이를 제외한 모두가 투표해요. 방장이 마감하기 전까지 선택을 바꿀 수 있어요.
      </p>
      {#if tied}<div class="tip">현재 동점이에요. 다음으로 넘어가면 공동 1위만 다시 투표해요.</div>{/if}
      <div class="mt-5 space-y-2">
        {#each vote.tally as row (row.id)}
          <button
            class="ballot"
            class:selected={row.id === vote.mine}
            disabled={!vote.canVote || ui.busy}
            aria-pressed={row.id === vote.mine}
            onclick={() => send({ type: 'vote', target: row.id, voteRound: vote!.voteRound })}
          >
            <span class="flex min-w-0 flex-1 items-center gap-2 text-left font-bold">
              <span>{playerName(row.id)}{row.id === me.id ? ' (나)' : ''}</span>
              {#if roster.get(row.id)?.ai}<span class="ai-badge">AI</span>{/if}
              {#if row.id === vote.mine}<Check size={18} strokeWidth={3} />{/if}
            </span>
            <span class="sr-only">{row.count}표</span>
            <span class="vote-icons" aria-hidden="true">
              {#each Array(row.count) as _, i (i)}
                <UserRound size={16} fill="currentColor" strokeWidth={1.5} />
              {/each}
            </span>
          </button>
        {/each}
      </div>
      {#if host}
        <div class="sticky-action">
          <button
            class="primary w-full"
            disabled={!vote.tally[0].count || ui.busy}
            onclick={() => (modal = 'next')}
          >
            다음 <ChevronRight size={20} />
          </button>
        </div>
      {/if}
    </main>
  {:else if phase === 'guess'}
    <main class="play-list pt-9">
      <h1>{caught}님은 스파이였습니다.</h1>
      <p class="mt-3 mb-6 text-lg">하지만 {caught}님이 이 장소를 맞추면 스파이의 승리로 끝납니다.</p>
      {#if room.caughtId === me.id}
        <p class="tip">정답이라고 생각하는 장소를 하나 고르세요. 이전 메모도 함께 표시돼요.</p>
        {#each places as p (p.id)}
          <button
            class="play-row w-full text-left"
            onclick={() => {
              guess = p.id
              modal = 'guess'
            }}
          >
            <span class="flex-1">{p.name}</span>
            {#if notes.marks[p.id] === 'yes'}<Check color="#147d55" />
            {:else if notes.marks[p.id] === 'no'}<X color="#c74545" />{/if}
            <ChevronRight size={20} color="#8790a2" />
          </button>
        {/each}
      {:else}
        <div class="tip">스파이가 장소를 고르고 있어요.</div>
      {/if}
    </main>
  {:else if phase === 'result' && result}
    {@const won = result.spies.includes(me.id) === (result.winner === 'spies')}
    {#if won}
      <div aria-hidden="true" class="confetti">
        {#each Array(88) as _, i (i)}
          <i
            style:left={((i * 37) % 100) + '%'}
            style:animation-delay={(i % 29) * 0.1 + 's'}
            style:animation-duration={2.4 + (i % 8) * 0.25 + 's'}
            style:background={['#ffca45', '#f47b78', '#bfa4fc', '#4bd3c0', '#fff'][i % 5]}
          ></i>
        {/each}
      </div>
    {/if}
    <main class="page text-center">
      <Trophy class="mx-auto mb-4 text-gold" size={54} />
      <h1 class="text-gold">{result.winner === 'spies' ? '스파이' : '시민'} 팀 우승!</h1>
      <p class="my-5 text-lg">정답은 <b>{placeName(result.place)}</b>입니다.</p>
      {#if caught}
        <p class="secondary mb-6">
          {caught}님{result.guess
            ? '의 추측은 ' + placeName(result.guess) + '입니다.'
            : result.spies.includes(room.caughtId!)
              ? '이 장소를 고르지 못했어요.'
              : '은 스파이가 아니었습니다.'}
        </p>
      {/if}
      <section class="panel text-left">
        <h2 class="text-gold">스파이 · {result.spies.length}명</h2>
        <p class="mt-2 text-lg">{@render names(result.spies)}</p>
        <hr class="my-5 border-white/10" />
        <h2 class="text-gold">바보 · {result.fools.length}명 <small class="secondary">시민 팀</small></h2>
        <p class="mt-2 text-lg">{@render names(result.fools)}</p>
      </section>
      <p class="secondary mt-7">{remaining}초 뒤 대기실로 돌아가요.</p>
    </main>
  {/if}
</div>

{#snippet names(ids: string[])}
  {#each ids as id, i (id)}
    {i ? ', ' : ''}{playerName(id)}{#if roster.get(id)?.ai}<span class="ai-badge ml-1">AI</span>{/if}
  {:else}없음{/each}
{/snippet}

{#if modal === 'manage'}
  <Modal title="게임 관리" {close}>
    {#if canSkip}<button class="primary mb-3 w-full" onclick={() => (modal = 'skip')}>
        제한 시간 종료 · 투표로 이동
      </button>{/if}
    <button class="sub w-full" onclick={() => (modal = 'abort')}>게임 종료 · 대기실로 이동</button>
  </Modal>
{:else if modal === 'card'}
  <Modal title="내 카드" {close}><div class="card-text py-5 text-center">{@render identity()}</div></Modal>
{:else if modal === 'skip'}
  <Confirm
    title="지금 투표를 시작할까요?"
    detail="남은 시간을 종료하고 바로 투표로 넘어가요."
    label="투표 시작"
    action={{ type: 'skip' }}
    {close}
  />
{:else if modal === 'abort'}
  <Confirm
    title="대기실로 돌아갈까요?"
    detail="모든 참여자의 이번 게임을 종료해요."
    label="게임 종료"
    danger
    action={{ type: 'abort' }}
    {close}
  />
{:else if modal === 'next' && vote}
  <Confirm
    title="투표를 마칠까요?"
    detail={tied
      ? '공동 1위끼리 재투표를 진행해요.'
      : '현재 최다 득표자를 지목해요. 이후에는 투표를 바꿀 수 없어요.'}
    label="다음"
    action={{ type: 'next', voteRound: vote.voteRound }}
    {close}
  />
{:else if modal === 'guess'}
  <Confirm
    title="이 장소로 결정할까요?"
    detail={'선택한 장소는 ‘' + placeName(guess) + '’입니다. 제출하면 바꿀 수 없어요.'}
    label="정답 제출"
    action={{ type: 'guess', place: guess }}
    {close}
  />
{:else if modal === 'leave' && room.canLeave}
  <Confirm
    title="게임에서 나갈까요?"
    detail="진행 중인 게임에는 다시 참여할 수 없어요."
    label="나가기"
    action={{ type: 'leave' }}
    {close}
  />
{/if}
