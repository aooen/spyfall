<script lang="ts">
  import LogOut from '@lucide/svelte/icons/log-out'
  import Crown from '@lucide/svelte/icons/crown'
  import Minus from '@lucide/svelte/icons/minus'
  import Plus from '@lucide/svelte/icons/plus'
  import Play from '@lucide/svelte/icons/play'
  import Users from '@lucide/svelte/icons/users'
  import UserMinus from '@lucide/svelte/icons/user-minus'
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal'
  import Timer from '@lucide/svelte/icons/timer'
  import MapPin from '@lucide/svelte/icons/map-pin'
  import BriefcaseBusiness from '@lucide/svelte/icons/briefcase-business'
  import Drama from '@lucide/svelte/icons/drama'
  import HatGlasses from '@lucide/svelte/icons/hat-glasses'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import { expansionIds, maxSpecialRoles, type Player, type Settings } from '../shared'
  import { t, localePlaces } from './i18n.svelte'
  import { clock, send, ui, type Joined } from './session.svelte'
  import Modal from './Modal.svelte'
  import Confirm from './Confirm.svelte'

  let { me, room }: { me: Player; room: Joined } = $props()
  const host = $derived(me.id === room.hostId)
  const n = $derived(room.players.length)
  const s = $derived(room.settings)
  const maxCombined = $derived(maxSpecialRoles(n))
  const places = $derived(localePlaces())
  const roleTip = $derived(
    s.spies === 0 ? t('lobbyFoolsTip') : s.fools ? t('lobbyMixedTip') : t('lobbySpiesTip'),
  )
  let modal = $state<'maps' | 'time' | 'leave' | 'start' | 'kick' | null>(null)
  let kick = $state<Player>()
  let excluded = $state<string[]>([])
  const selected = $derived(places.filter((p) => (s.pinned ? p.id === s.pinned : !s.excluded.includes(p.id))))
  let editing = $state('')
  const currentMaps = $derived(JSON.stringify([s.pinned, s.excluded]))
  let hours = $state(0)
  let minutes = $state(0)
  let seconds = $state(0)
  let confirmedRevision = $state(0)
  const total = $derived((hours || 0) * 3600 + (minutes || 0) * 60 + (seconds || 0))
  const close = () => (modal = null)

  async function configure(changes: Partial<Settings>) {
    if (host && (await send({ type: 'settings', settings: { ...s, ...changes } }))) close()
  }
  function adjust(key: 'spies' | 'fools', delta: number) {
    const spies = key === 'spies' ? s.spies + delta : s.spies
    const fools =
      key === 'fools'
        ? s.fools + delta
        : Math.max(spies === 0 ? 1 : 0, Math.min(s.fools, maxCombined - spies))
    void configure({ spies, fools })
  }
  function setTime(time: number) {
    hours = Math.floor(time / 3600)
    minutes = Math.floor(time / 60) % 60
    seconds = time % 60
  }
  function openPlaces() {
    editing = currentMaps
    excluded = places.filter((p) => !selected.includes(p)).map((p) => p.id)
    modal = 'maps'
  }
  function togglePlace(id: string) {
    if (!host) return
    if (excluded.includes(id)) excluded = excluded.filter((item) => item !== id)
    else excluded = [...excluded, id]
  }
  $effect(() => {
    if ((modal === 'start' || modal === 'kick') && room.revision !== confirmedRevision) close()
    if (modal === 'maps' && editing !== currentMaps) {
      if (host) close()
      else openPlaces()
    }
  })
</script>

{#snippet stepper(key: 'spies' | 'fools', label: string, min: number, max: number)}
  <div class="flex items-center gap-1">
    {#if host}
      <button
        class="step"
        disabled={s[key] <= min || ui.busy}
        aria-label={t('lobbyDecrease', { label })}
        onclick={() => adjust(key, -1)}
      >
        <Minus size={17} />
      </button>
    {/if}
    <b class="min-w-12 text-center tabular-nums">{t('playerCount', { count: s[key] })}</b>
    {#if host}
      <button
        class="step"
        disabled={s[key] >= max || ui.busy}
        aria-label={t('lobbyIncrease', { label })}
        onclick={() => adjust(key, 1)}
      >
        <Plus size={17} />
      </button>
    {/if}
  </div>
{/snippet}

<main class="page lobby">
  <div class="mb-6 flex items-center justify-between gap-3">
    <div class="min-w-0">
      <p class="mb-1 text-sm font-semibold text-gold">{t('lobbyTitle')}</p>
      <h1>{room.name}</h1>
    </div>
    <button class="pill shrink-0" onclick={() => (modal = 'leave')}>
      <LogOut size={16} />{host ? t('lobbyCloseRoom') : t('leave')}
    </button>
  </div>
  <section class="panel">
    <h2 class="section-heading"><SlidersHorizontal size={20} />{t('lobbySettings')}</h2>
    <button
      class="setting"
      disabled={!host}
      onclick={() => {
        setTime(s.seconds)
        modal = 'time'
      }}
    >
      <span><Timer />{t('lobbyTime')}</span>
      <b class="inline-flex items-center gap-1.5 tabular-nums">
        {clock(s.seconds)}{#if host}<ChevronRight size={18} />{/if}
      </b>
    </button>
    <div class="setting">
      <span><HatGlasses />{t('lobbySpies')}</span>{@render stepper(
        'spies',
        t('lobbySpies'),
        0,
        n < 3 ? 1 : maxCombined - s.fools,
      )}
    </div>
    <div class="setting">
      <span><Drama />{t('lobbyFools')}</span>{@render stepper(
        'fools',
        t('lobbyFools'),
        s.spies === 0 ? 1 : 0,
        maxCombined - s.spies,
      )}
    </div>
    {#if host}
      <button
        class="setting"
        disabled={ui.busy}
        aria-label={t('lobbyJobs')}
        role="switch"
        aria-checked={s.jobs}
        onclick={() => configure({ jobs: !s.jobs })}
      >
        <span><BriefcaseBusiness />{t('lobbyJobs')}</span>
        <span class="switch" class:on={s.jobs}></span>
      </button>
    {:else}
      <div class="setting">
        <span><BriefcaseBusiness />{t('lobbyJobs')}</span><b class="min-w-12 text-center">
          {s.jobs ? t('lobbyYes') : t('lobbyNo')}
        </b>
      </div>
    {/if}
    <button class="setting" onclick={openPlaces}>
      <span><MapPin />{t('lobbyLocation')}</span>
      <b class="flex items-center justify-end gap-1 text-right">
        <span>
          {selected.length === 1 ? selected[0].name : t('lobbyRandomLocation', { count: selected.length })}
        </span>
        <ChevronRight size={18} />
      </b>
    </button>
    <p class="secondary mt-2 text-[13px] leading-5" aria-live="polite">{roleTip}</p>
    {#if n >= 3 && (s.spies + s.fools) * 2 > n}
      <p role="status" class="mt-2 text-[13px] font-semibold leading-5 text-gold">
        {t('lobbyBalanceWarning')}
      </p>
    {/if}
  </section>
  <section class="panel mt-4">
    <h2 class="section-heading">
      <Users size={20} />{t('players')} <span class="text-gold">{t('playerCount', { count: n })}</span>
    </h2>
    {#each room.players as p (p.id)}
      <div class="player flex items-center gap-2">
        <span class="avatar">{[...p.name][0]}</span>
        <b>{p.name}</b>
        {#if p.ai}<span class="ai-badge">AI</span>{/if}
        {#if p.id === me.id}<small class="badge">{t('me')}</small>{/if}
        {#if p.id === room.hostId}<span class="ml-auto inline-flex items-center gap-1 text-sm text-gold">
            <Crown size={16} />{t('lobbyHost')}
          </span>
        {:else if host}
          <button
            class="icon-button ml-auto"
            aria-label={t('lobbyRemovePlayer', { name: p.name })}
            onclick={() => {
              kick = p
              confirmedRevision = room.revision
              modal = 'kick'
            }}
          >
            <UserMinus size={18} />
          </button>
        {/if}
      </div>
    {/each}
  </section>
  <div class="sticky-action">
    {#if host}
      <button
        disabled={n < 3 || ui.busy}
        class="primary w-full"
        onclick={() => {
          confirmedRevision = room.revision
          modal = 'start'
        }}
      >
        <Play size={19} fill="currentColor" />{n < 3 ? t('lobbyMinimumPlayers') : t('lobbyStart')}
      </button>
    {:else}
      <p class="sub justify-center">{t('lobbyWaiting')}</p>
    {/if}
  </div>
</main>

{#if modal === 'leave'}
  {#if host}
    <Confirm
      title={t('lobbyCloseTitle')}
      detail={t('lobbyCloseDetail')}
      label={t('lobbyCloseRoom')}
      danger
      action={{ type: 'leave' }}
      {close}
    />
  {:else}
    <Confirm
      title={t('leaveTitle')}
      detail={t('lobbyLeaveDetail')}
      label={t('leave')}
      action={{ type: 'leave' }}
      {close}
    />
  {/if}
{:else if modal === 'kick' && kick}
  <Confirm
    title={t('lobbyRemoveTitle')}
    detail={t('lobbyRemoveDetail', { name: kick.name })}
    label={t('lobbyRemove')}
    danger
    action={{ type: 'kick', target: kick.id }}
    {close}
  />
{:else if modal === 'start'}
  <Confirm
    title={t('lobbyStartTitle')}
    detail={t('lobbyStartDetail', { players: n, spies: s.spies, fools: s.fools, time: clock(s.seconds) })}
    label={t('lobbyStart')}
    action={{ type: 'start' }}
    {close}
  />
{:else if modal === 'time'}
  <Modal title={t('lobbyTime')} {close}>
    <form
      onsubmit={(e) => {
        e.preventDefault()
        void configure({ seconds: total })
      }}
    >
      <div class="flex gap-2">
        <label class="time-input">
          <input type="number" inputmode="numeric" min="0" max="24" bind:value={hours} />{t('lobbyHours')}
        </label>
        <label class="time-input">
          <input type="number" inputmode="numeric" min="0" max="59" bind:value={minutes} />{t('lobbyMinutes')}
        </label>
        <label class="time-input">
          <input type="number" inputmode="numeric" min="0" max="59" bind:value={seconds} />{t('lobbySeconds')}
        </label>
      </div>
      <p class="secondary my-4 text-sm">{t('lobbyTimeHint')}</p>
      <div class="flex flex-wrap gap-2">
        {#each [3, 5, 8, 10, 15] as m (m)}
          <button type="button" class="pill" onclick={() => setTime(m * 60)}>
            {t('lobbyPreset', { minutes: m })}
          </button>
        {/each}
      </div>
      <button class="primary mt-6 w-full" disabled={!total || total > 86400 || ui.busy}>
        {t('lobbyApply')}
      </button>
    </form>
  </Modal>
{:else if modal === 'maps'}
  <Modal title={t('lobbyLocationsTitle')} {close}>
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <b class="text-gold">
        {t('lobbyLocationCount', { count: places.length - excluded.length, total: places.length })}
      </b>
      {#if host}
        <div class="flex flex-wrap gap-2">
          <button class="pill" onclick={() => (excluded = [...expansionIds])}>{t('lobbyBaseOnly')}</button>
          <button class="pill" onclick={() => (excluded = [])}>{t('lobbySelectAll')}</button>
          <button class="pill" onclick={() => (excluded = places.map((p) => p.id))}>
            {t('lobbyClearAll')}
          </button>
        </div>
      {/if}
    </div>
    <p class="secondary mb-2 text-sm" aria-live="polite">
      {excluded.length === places.length ? t('lobbySelectOne') : t('lobbyLocationHint')}
    </p>
    <div class="max-h-[40dvh] overflow-y-auto overscroll-contain">
      {#each places as p (p.id)}
        <label class="map-option flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            checked={!excluded.includes(p.id)}
            disabled={!host}
            onchange={() => togglePlace(p.id)}
          />
          {p.name}
          {#if expansionIds.includes(p.id)}<small class="text-gold">{t('lobbyExpansion')}</small>{/if}
          {#if excluded.includes(p.id)}<small class="secondary ml-auto">{t('lobbyExcluded')}</small>{/if}
        </label>
      {/each}
    </div>
    <button
      class="primary mt-4 w-full"
      disabled={ui.busy || (host && excluded.length === places.length)}
      onclick={() => (host ? configure({ excluded, pinned: null }) : close())}
    >
      {host ? t('lobbyApply') : t('close')}
    </button>
  </Modal>
{/if}
