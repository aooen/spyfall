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
  import { resultRole, type Player } from '../shared'
  import { roleMessage } from '../i18n'
  import { t, locale, placeName, localizedJob, localePlaces } from './i18n.svelte'
  import { clock, send, ui, notify, type Joined } from './session.svelte'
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
  const places = $derived(localePlaces())
  const card = $derived(room.card)
  const canSkip = $derived(['countdown', 'reveal', 'play'].includes(phase))
  const roster = $derived(new Map(room.players.map((p) => [p.id, p])))
  const playerName = (id: string) => roster.get(id)?.name
  const caught = $derived((room.caughtId && playerName(room.caughtId)) ?? '')
  const parts = {
    lobby: 'gameLobby',
    countdown: 'gameReady',
    reveal: 'gameReveal',
    play: 'gamePlay',
    vote: 'gameVote',
    guess: 'gameGuess',
    result: 'gameResult',
  } as const
  const wins = { spies: 'spiesWin', fools: 'foolsWin', citizens: 'citizensWin' } as const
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
    const mark = notes.marks[id]
    return t(mark === 'yes' ? 'markBold' : mark === 'no' ? 'markStruck' : 'markNone', { name })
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
      notify(t('notesSaveError'))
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

<!-- Let translators place the emphasized value anywhere in the sentence. -->
{#snippet highlighted(message: string, value: string, gold = false)}
  {#each message.split('{value}') as part, i (i)}{#if i}<b class:text-gold={gold}>
        {value}
      </b>{/if}{part}{/each}
{/snippet}

{#snippet identity()}
  {#if card?.spy}
    <h1>{t('spyCard')}</h1>
    <p>{t('spyObjective')}</p>
  {:else if card}
    <h1>{t('citizenCard')}</h1>
    <p>{@render highlighted(t('cardLocation'), placeName(card.place))}</p>
    {#if card.job}<p>{@render highlighted(t('cardJob'), localizedJob(card.place, card.job))}</p>{/if}
  {/if}
{/snippet}

<div class="game" class:paper={phase === 'play' || phase === 'vote' || phase === 'guess'}>
  <header class="game-top">
    <div class="game-bar">
      <div>
        {#if room.canLeave && phase !== 'result'}
          <button class="game-link" onclick={() => (modal = 'leave')}>{t('leave')}</button>
        {:else if phase === 'play'}
          <button class="game-link" onclick={() => (modal = 'card')}><Eye size={18} />{t('myCard')}</button>
        {/if}
      </div>
      <b>
        {#if phase === 'play'}<Timer size={21} />{clock(remaining)}{:else}{t(parts[phase])}{/if}
      </b>
      <div class="justify-self-end">
        {#if host && phase !== 'result'}
          <button aria-label={t('manageGame')} class="icon-button" onclick={() => (modal = 'manage')}>
            <Ellipsis />
          </button>
        {:else if room.canLeave && phase === 'play'}
          <button class="game-link" onclick={() => (modal = 'card')}>{t('myCard')}</button>
        {/if}
      </div>
    </div>
    {#if phase === 'play'}
      <nav class="tabs flex">
        <button class:chosen={mapTab} onclick={() => tab('map')}>
          <MapPin size={18} />{t('locationList')}
        </button>
        <button class:chosen={!mapTab} onclick={() => tab('people')}>
          <Users size={18} />{t('players')}
        </button>
      </nav>
    {/if}
  </header>

  {#if phase === 'countdown' || phase === 'reveal'}
    <main class="reveal flex flex-col items-center justify-center text-center">
      {#if phase === 'countdown'}
        <p class="secondary">{t('hideScreen')}</p>
        {#key remaining}<strong class="countdown">{remaining || 1}</strong>{/key}
      {:else if remaining}
        <div class="card-text">{@render identity()}</div>
        <div class="mt-12 text-sm text-slate-400">{t('discussionStarts', { seconds: remaining })}</div>
      {/if}
    </main>
  {:else if phase === 'play'}
    <main class="notebook" class:map={mapTab}>
      <p class="memo-tip">{t(showMarks ? 'notesHint' : 'locationHint')}</p>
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
            <span>{item.name}{item.id === me.id ? ' (' + t('me') + ')' : ''}</span>
            {#if !mapTab && roster.get(item.id)?.ai}<span class="ai-badge">AI</span>{/if}
          </button>
        {/each}
      </div>
    </main>
  {:else if phase === 'vote' && vote}
    <main class="play-list pt-7">
      <h1>{t(vote.voteRound > 1 ? 'runoff' : foolsOnly ? 'findFool' : 'findSpy')}</h1>
      <p class="my-3 text-[15px] text-slate-600">
        {t(foolsOnly ? 'everyoneVotes' : 'noSpyVotes')}
        {t('ballotRules')}
      </p>
      <div
        class="flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold"
        aria-live="polite"
      >
        <UserRound size={17} />
        {t('votesCast')}
        <progress
          class="min-w-0 flex-1 accent-slate-800"
          value={vote.submitted}
          max={vote.eligible || 1}
          aria-label={t('votingProgress')}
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
            {t('abstain')}{#if vote.abstained}<Check size={18} strokeWidth={3} />{/if}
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
              <span>{playerName(id)}{id === me.id ? ' (' + t('me') + ')' : ''}</span>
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
            {t('voteNext')}
            <ChevronRight size={20} />
          </button>
        </div>
      {/if}
    </main>
  {:else if phase === 'guess'}
    <main class="play-list pt-9">
      <h1>{t(foolsOnly ? 'caughtFool' : 'caughtSpy', { name: caught })}</h1>
      <p class="mt-3 mb-6 text-lg">
        {t(foolsOnly ? 'foolsLastChance' : 'spiesLastChance', { name: caught })}
      </p>
      {#if room.caughtId === me.id}
        <p class="tip">{t(foolsOnly ? 'foolGuessHint' : 'spyGuessHint')}</p>
        <div class="map-grid">
          {#each places as p (p.id)}
            {@const blocked = p.id === room.shownPlace}
            <button
              class="note"
              disabled={blocked}
              class:strong={!blocked && notes.marks[p.id] === 'yes'}
              class:struck={blocked || notes.marks[p.id] === 'no'}
              aria-label={blocked ? t('blockedGuess', { name: p.name }) : memoLabel(p.id, p.name)}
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
        <div class="tip">{t('choosingLocation', { name: caught })}</div>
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
      <h1 class="text-gold">{t(wins[result.winner])}</h1>
      <p class="mt-5 text-lg">{roleMessage(locale.current, role.myRole, role.myTeam)}</p>
      <p class="my-4 text-lg">
        {#if room.shownPlace}{@render highlighted(t('shownLocation'), placeName(room.shownPlace))}<br />{/if}
        {@render highlighted(t('actualLocation'), placeName(result.place), true)}
      </p>
      {#if caught}
        <p class="secondary mb-6">
          {#if result.guess}
            {t('guessResult', { name: caught, place: placeName(result.guess) })}
          {:else if (foolsOnly ? result.fools : result.spies).includes(room.caughtId!)}
            {t('missedGuess', { name: caught })}
          {:else}
            {t(foolsOnly ? 'notAFool' : 'notASpy', { name: caught })}
          {/if}
        </p>
      {:else}
        <p class="secondary mb-6">{t('allAbstained')}</p>
      {/if}
      <section class="panel text-left">
        {#if !foolsOnly}
          <h2 class="text-gold">{t('spyCount', { count: result.spies.length })}</h2>
          <p class="mt-2 text-lg">{@render names(result.spies)}</p>
          <hr class="my-5 border-white/10" />
        {/if}
        <h2 class="text-gold">
          {t(foolsOnly ? 'foolTeamCount' : 'foolCount', { count: result.fools.length })}
          {#if !foolsOnly}<small class="secondary">{t('citizenTeam')}</small>{/if}
        </h2>
        <p class="mt-2 text-lg">{@render names(result.fools)}</p>
      </section>
      <button class="primary mt-6 w-full" disabled={ui.busy} onclick={() => send({ type: 'return_lobby' })}>
        {t('returnLobby')}
      </button>
      <p class="secondary mt-3 text-sm">{t(host ? 'returnTogether' : 'returnAlone')}</p>
    </main>
  {/if}
</div>

{#snippet names(ids: string[])}
  {#each ids as id, i (id)}
    {i ? ', ' : ''}{playerName(id)}{#if roster.get(id)?.ai}<span class="ai-badge ml-1">AI</span>{/if}
  {:else}{t('noPlayers')}{/each}
{/snippet}

{#if modal === 'manage'}
  <Modal title={t('manageGame')} {close}>
    {#if phase === 'play'}
      <h2 class="mb-3 flex items-center gap-2"><Timer size={18} />{t('addTime')}</h2>
      <div class="mb-6 grid grid-cols-4 gap-2">
        {#each [30, 60, 180, 300] as seconds (seconds)}
          <button
            class="step-time"
            disabled={ui.busy}
            onclick={async () => {
              if (await send({ type: 'extend', seconds })) close()
            }}
          >
            {seconds < 60 ? t('addSeconds', { count: seconds }) : t('addMinutes', { count: seconds / 60 })}
          </button>
        {/each}
      </div>
    {/if}
    {#if canSkip}<button class="primary mb-3 w-full" onclick={() => (modal = 'skip')}>
        {t('skipToVote')}
      </button>{/if}
    <button class="sub w-full" onclick={() => (modal = 'abort')}>{t('endToLobby')}</button>
  </Modal>
{:else if modal === 'card'}
  <Modal title={t('myCard')} {close}>
    <div class="card-text py-5 text-center">{@render identity()}</div>
  </Modal>
{:else if modal === 'skip'}
  <Confirm
    title={t('startVotingTitle')}
    detail={t('startVotingDetail')}
    label={t('startVoting')}
    action={{ type: 'skip' }}
    {close}
  />
{:else if modal === 'abort'}
  <Confirm
    title={t('endGameTitle')}
    detail={t('endGameDetail')}
    label={t('endGame')}
    danger
    action={{ type: 'abort' }}
    {close}
  />
{:else if modal === 'next' && vote}
  <Confirm
    title={t('finishVotingTitle')}
    detail={vote.submitted < vote.eligible
      ? t('votesMissing', { count: vote.eligible - vote.submitted })
      : t('allVoted')}
    label={t('finishVoting')}
    action={{ type: 'next', voteRound: vote.voteRound, confirmed: true }}
    {close}
  />
{:else if modal === 'guess'}
  <Confirm
    title={t('guessTitle')}
    detail={t('guessDetail', { place: placeName(guess) })}
    label={t('submitGuess')}
    action={{ type: 'guess', place: guess }}
    {close}
  />
{:else if modal === 'leave' && room.canLeave}
  <Confirm
    title={t('leaveTitle')}
    detail={t('leaveRoundDetail')}
    label={t('leave')}
    action={{ type: 'leave' }}
    {close}
  />
{/if}
