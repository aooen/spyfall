<script lang="ts">
  import { untrack } from 'svelte'
  import Check from '@lucide/svelte/icons/check'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import MapPin from '@lucide/svelte/icons/map-pin'
  import Users from '@lucide/svelte/icons/users'
  import UserRound from '@lucide/svelte/icons/user-round'
  import Eye from '@lucide/svelte/icons/eye'
  import Ellipsis from '@lucide/svelte/icons/ellipsis'
  import Trophy from '@lucide/svelte/icons/trophy'
  import Timer from '@lucide/svelte/icons/timer'
  import { places, resultRole, teamNames, type Player } from '../shared'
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
  const foolsOnly = $derived(room.settings.spies === 0)
  const suspect = $derived(foolsOnly ? '바보' : '스파이')
  const card = $derived(room.card)
  const canSkip = $derived(['countdown', 'reveal', 'play'].includes(phase))
  const roster = $derived(new Map(room.players.map((p) => [p.id, p])))
  const playerName = (id: string) => roster.get(id)?.name
  const caught = $derived(room.caughtId && playerName(room.caughtId))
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
  function mark(id: string) {
    const value = notes.marks[id]
    if (value === 'no') delete notes.marks[id]
    else notes.marks[id] = value === 'yes' ? 'no' : 'yes'
  }
  function memoLabel(id: string, name: string) {
    return name + ({ yes: ' · 강조', no: ' · 취소선' }[notes.marks[id]] ?? ' · 표시 없음')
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

<div class="game" class:paper={phase === 'play' || phase === 'vote' || phase === 'guess'}>
  <header class="game-top">
    <div class="game-bar">
      <div>
        {#if room.canLeave && phase !== 'result'}
          <button class="game-link" onclick={() => (modal = 'leave')}>나가기</button>
        {:else if phase === 'play'}
          <button class="game-link" onclick={() => (modal = 'card')}><Eye size={18} />내 카드</button>
        {/if}
      </div>
      <b>
        {#if phase === 'play'}<Timer size={21} />{clock(remaining)}{:else}{parts[phase]}{/if}
      </b>
      <div class="justify-self-end">
        {#if host && phase !== 'result'}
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
    <main class="notebook" class:map={mapTab}>
      <p class="memo-tip">
        {showMarks
          ? '이름을 누르면 굵게 → 취소선 → 해제 순으로 바뀌어요.'
          : '내 장소는 굵게 표시돼요. 참여자 탭에서 메모할 수 있어요.'}
      </p>
      <div class={mapTab ? 'map-grid' : 'people-list'}>
        {#each mapTab ? places : room.players as item (item.id)}
          <button
            class="note"
            class:strong={item.id === card?.place || (showMarks && notes.marks[item.id] === 'yes')}
            class:struck={showMarks && notes.marks[item.id] === 'no'}
            disabled={!showMarks}
            aria-label={showMarks ? memoLabel(item.id, item.name) : undefined}
            onclick={() => mark(item.id)}
          >
            <span>{item.name}{item.id === me.id ? ' (나)' : ''}</span>
            {#if !mapTab && roster.get(item.id)?.ai}<span class="ai-badge">AI</span>{/if}
          </button>
        {/each}
      </div>
    </main>
  {:else if phase === 'vote' && vote}
    <main class="play-list pt-7">
      <h1>{vote.voteRound > 1 ? '공동 1위 재투표' : '누가 ' + suspect + '일까요?'}</h1>
      <p class="my-3 text-[15px] text-slate-600">
        {foolsOnly ? '모두가 투표해요.' : '스파이를 제외한 모두가 투표해요.'} 기권도 참여로 집계되며 마감 전까지
        선택을 바꿀 수 있어요.
      </p>
      <div
        class="flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold"
        aria-live="polite"
      >
        <UserRound size={17} /> 투표 참여
        <progress
          class="min-w-0 flex-1 accent-slate-800"
          value={vote.submitted}
          max={vote.eligible || 1}
          aria-label="투표 참여율"
        ></progress>
        <span class="tabular-nums">{vote.submitted} / {vote.eligible}</span>
      </div>
      <div class="mt-5 space-y-2">
        {#if vote.canVote}
          <button
            class="ballot justify-between font-semibold"
            class:selected={vote.abstained}
            disabled={ui.busy}
            aria-pressed={vote.abstained}
            onclick={() => send({ type: 'vote', target: null, voteRound: vote!.voteRound })}
          >
            기권{#if vote.abstained}<Check size={18} strokeWidth={3} />{/if}
          </button>
        {/if}
        {#each vote.candidates as id (id)}
          <button
            class="ballot"
            class:selected={id === vote.mine}
            disabled={!vote.canVote || ui.busy}
            aria-pressed={id === vote.mine}
            onclick={() => send({ type: 'vote', target: id, voteRound: vote!.voteRound })}
          >
            <span class="flex min-w-0 flex-1 items-center gap-2 text-left font-bold">
              <span>{playerName(id)}{id === me.id ? ' (나)' : ''}</span>
              {#if roster.get(id)?.ai}<span class="ai-badge">AI</span>{/if}
              {#if id === vote.mine}<Check size={18} strokeWidth={3} />{/if}
            </span>
          </button>
        {/each}
      </div>
      {#if host}
        <div class="sticky-action">
          <button
            class="primary w-full"
            disabled={ui.busy || !vote.submitted}
            onclick={() => {
              if (vote && vote.submitted === vote.eligible)
                void send({ type: 'next', voteRound: vote.voteRound })
              else modal = 'next'
            }}
          >
            다음 <ChevronRight size={20} />
          </button>
        </div>
      {/if}
    </main>
  {:else if phase === 'guess'}
    <main class="play-list pt-9">
      <h1>{caught}님은 {suspect}였습니다.</h1>
      <p class="mt-3 mb-6 text-lg">하지만 {caught}님이 실제 장소를 맞추면 {suspect} 팀이 승리합니다.</p>
      {#if room.caughtId === me.id}
        <p class="tip">
          {foolsOnly
            ? '내 카드의 장소는 취소선으로 제외했어요. 실제 장소를 하나 고르세요.'
            : '정답이라고 생각하는 장소를 하나 고르세요. 이전 메모도 함께 표시돼요.'}
        </p>
        <div class="map-grid">
          {#each places as p (p.id)}
            {@const blocked = p.id === room.shownPlace}
            <button
              class="note"
              disabled={blocked}
              class:strong={!blocked && notes.marks[p.id] === 'yes'}
              class:struck={blocked || notes.marks[p.id] === 'no'}
              aria-label={blocked ? p.name + ' · 내 카드 장소 제외' : memoLabel(p.id, p.name)}
              onclick={() => {
                guess = p.id
                modal = 'guess'
              }}
            >
              <span>{p.name}</span>
            </button>
          {/each}
        </div>
      {:else}
        <div class="tip">{suspect}가 장소를 고르고 있어요.</div>
      {/if}
    </main>
  {:else if phase === 'result' && result}
    {@const role = resultRole(result, me.id)}
    {#if role.myTeam === result.winner}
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
      <h1 class="text-gold">{teamNames[result.winner]} 팀 우승!</h1>
      <p class="mt-5 text-lg">{role.roleMessage}</p>
      <p class="my-4 text-lg">
        {#if room.shownPlace}내 카드에 표시된 장소는 <b>{placeName(room.shownPlace)}</b>입니다.<br />{/if}
        실제 장소는 <b class="text-gold">{placeName(result.place)}</b>입니다.
      </p>
      {#if caught}
        <p class="secondary mb-6">
          {caught}님{result.guess
            ? '의 추측은 ' + placeName(result.guess) + '입니다.'
            : (foolsOnly ? result.fools : result.spies).includes(room.caughtId!)
              ? '이 장소를 고르지 못했어요.'
              : '은 ' + suspect + '가 아니었습니다.'}
        </p>
      {:else}
        <p class="secondary mb-6">모든 제출표가 기권이라 지목된 사람이 없어요.</p>
      {/if}
      <section class="panel text-left">
        {#if !foolsOnly}
          <h2 class="text-gold">스파이 · {result.spies.length}명</h2>
          <p class="mt-2 text-lg">{@render names(result.spies)}</p>
          <hr class="my-5 border-white/10" />
        {/if}
        <h2 class="text-gold">
          {foolsOnly ? '바보 팀' : '바보'} · {result.fools.length}명 {#if !foolsOnly}<small class="secondary">
              시민 팀
            </small>{/if}
        </h2>
        <p class="mt-2 text-lg">{@render names(result.fools)}</p>
      </section>
      <button class="primary mt-6 w-full" disabled={ui.busy} onclick={() => send({ type: 'return_lobby' })}>
        대기실로 돌아가기
      </button>
      <p class="secondary mt-3 text-sm">
        {host ? '아직 결과를 보는 참여자도 함께 돌아가요.' : '다른 참여자는 계속 결과를 볼 수 있어요.'}
      </p>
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
    {#if phase === 'play'}
      <h2 class="mb-3 flex items-center gap-2"><Timer size={18} />시간 추가</h2>
      <div class="mb-6 grid grid-cols-4 gap-2">
        {#each [30, 60, 180, 300] as seconds (seconds)}
          <button
            class="step-time"
            disabled={ui.busy}
            onclick={async () => {
              if (await send({ type: 'extend', seconds })) close()
            }}
          >
            +{seconds < 60 ? seconds + '초' : seconds / 60 + '분'}
          </button>
        {/each}
      </div>
    {/if}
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
    detail={vote.submitted < vote.eligible
      ? '아직 ' +
        (vote.eligible - vote.submitted) +
        '명이 참여하지 않았어요. 지금까지 제출된 표만으로 마감할까요?'
      : '모두 투표했어요. 지금 마감할까요?'}
    label="투표 마감"
    action={{ type: 'next', voteRound: vote.voteRound, confirmed: true }}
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
    title="방에서 나갈까요?"
    detail="진행 중인 게임에는 다시 참여할 수 없어요."
    label="나가기"
    action={{ type: 'leave' }}
    {close}
  />
{/if}
