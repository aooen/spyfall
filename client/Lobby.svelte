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
  import { expansionIds, places, maxSpecialRoles, type Player, type Settings } from '../shared'
  import { clock, send, ui, type Joined } from './session.svelte'
  import Modal from './Modal.svelte'
  import Confirm from './Confirm.svelte'

  let { me, room }: { me: Player; room: Joined } = $props()
  const host = $derived(me.id === room.hostId)
  const n = $derived(room.players.length)
  const s = $derived(room.settings)
  const maxCombined = $derived(maxSpecialRoles(n))
  const spyTip = '스파이는 장소를 모르며, 최대한 들키지 않고 장소를 알아내야 합니다.'
  const roleTip = $derived(
    s.spies === 0
      ? '바보는 장소를 잘못 알고 있습니다. 투표로 지목되지 않거나 원래 장소를 알아내야 승리합니다.'
      : s.fools
        ? spyTip + ' 바보는 장소를 잘못 알고 있습니다.'
        : spyTip,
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
        aria-label={label + ' 줄이기'}
        onclick={() => adjust(key, -1)}
      >
        <Minus size={17} />
      </button>
    {/if}
    <b class="min-w-12 text-center tabular-nums">{s[key]}명</b>
    {#if host}
      <button
        class="step"
        disabled={s[key] >= max || ui.busy}
        aria-label={label + ' 늘리기'}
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
      <p class="mb-1 text-sm font-semibold text-gold">대기실</p>
      <h1>{room.name}</h1>
    </div>
    <button class="pill shrink-0" onclick={() => (modal = 'leave')}>
      <LogOut size={16} />{host ? '방 닫기' : '나가기'}
    </button>
  </div>
  <section class="panel">
    <h2 class="section-heading"><SlidersHorizontal size={20} />게임 설정</h2>
    <button
      class="setting"
      disabled={!host}
      onclick={() => {
        setTime(s.seconds)
        modal = 'time'
      }}
    >
      <span><Timer />제한 시간</span>
      <b class="inline-flex items-center gap-1.5 tabular-nums">
        {clock(s.seconds)}{#if host}<ChevronRight size={18} />{/if}
      </b>
    </button>
    <div class="setting">
      <span><HatGlasses />스파이</span>{@render stepper(
        'spies',
        '스파이',
        0,
        n < 3 ? 1 : maxCombined - s.fools,
      )}
    </div>
    <div class="setting">
      <span><Drama />바보</span>{@render stepper(
        'fools',
        '바보',
        s.spies === 0 ? 1 : 0,
        maxCombined - s.spies,
      )}
    </div>
    {#if host}
      <button
        class="setting"
        disabled={ui.busy}
        aria-label="직업 사용"
        role="switch"
        aria-checked={s.jobs}
        onclick={() => configure({ jobs: !s.jobs })}
      >
        <span><BriefcaseBusiness />직업 사용</span>
        <span class="switch" class:on={s.jobs}></span>
      </button>
    {:else}
      <div class="setting">
        <span><BriefcaseBusiness />직업 사용</span><b class="min-w-12 text-center">
          {s.jobs ? '예' : '아니오'}
        </b>
      </div>
    {/if}
    <button class="setting" onclick={openPlaces}>
      <span><MapPin />장소</span>
      <b class="flex items-center justify-end gap-1 text-right">
        <span>{selected.length === 1 ? selected[0].name : selected.length + '곳 중 무작위'}</span>
        <ChevronRight size={18} />
      </b>
    </button>
    <p class="secondary mt-2 text-[13px] leading-5" aria-live="polite">{roleTip}</p>
    {#if n >= 3 && (s.spies + s.fools) * 2 > n}
      <p role="status" class="mt-2 text-[13px] font-semibold leading-5 text-gold">
        스파이와 바보가 참여자의 절반을 넘어 게임 밸런스가 맞지 않을 수 있습니다.
      </p>
    {/if}
  </section>
  <section class="panel mt-4">
    <h2 class="section-heading"><Users size={20} />참여자 <span class="text-gold">{n}명</span></h2>
    {#each room.players as p (p.id)}
      <div class="player flex items-center gap-2">
        <span class="avatar">{[...p.name][0]}</span>
        <b>{p.name}</b>
        {#if p.ai}<span class="ai-badge">AI</span>{/if}
        {#if p.id === me.id}<small class="badge">나</small>{/if}
        {#if p.id === room.hostId}<span class="ml-auto inline-flex items-center gap-1 text-sm text-gold">
            <Crown size={16} />방장
          </span>
        {:else if host}
          <button
            class="icon-button ml-auto"
            aria-label={p.name + ' 내보내기'}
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
        <Play size={19} fill="currentColor" />{n < 3 ? '3명부터 시작할 수 있어요' : '게임 시작'}
      </button>
    {:else}
      <p class="sub justify-center">방장이 게임을 시작하면 함께 입장해요</p>
    {/if}
  </div>
</main>

{#if modal === 'leave'}
  {#if host}
    <Confirm
      title="방을 닫을까요?"
      detail="이 방이 삭제되고 모든 참여자가 방 목록으로 돌아가요."
      label="방 닫기"
      danger
      action={{ type: 'leave' }}
      {close}
    />
  {:else}
    <Confirm
      title="방에서 나갈까요?"
      detail="방 목록으로 돌아갑니다."
      label="나가기"
      action={{ type: 'leave' }}
      {close}
    />
  {/if}
{:else if modal === 'kick' && kick}
  <Confirm
    title="참여자를 내보낼까요?"
    detail={kick.name + '님을 대기실에서 내보냅니다.'}
    label="내보내기"
    danger
    action={{ type: 'kick', target: kick.id }}
    {close}
  />
{:else if modal === 'start'}
  <Confirm
    title="게임을 시작할까요?"
    detail={n +
      '명 · 스파이 ' +
      s.spies +
      '명 · 바보 ' +
      s.fools +
      '명 · ' +
      clock(s.seconds) +
      '\n3초 뒤 각자의 역할이 공개돼요.'}
    label="게임 시작"
    action={{ type: 'start' }}
    {close}
  />
{:else if modal === 'time'}
  <Modal title="제한 시간" {close}>
    <form
      onsubmit={(e) => {
        e.preventDefault()
        void configure({ seconds: total })
      }}
    >
      <div class="flex gap-2">
        <label class="time-input">
          <input type="number" inputmode="numeric" min="0" max="24" bind:value={hours} />시간
        </label>
        <label class="time-input">
          <input type="number" inputmode="numeric" min="0" max="59" bind:value={minutes} />분
        </label>
        <label class="time-input">
          <input type="number" inputmode="numeric" min="0" max="59" bind:value={seconds} />초
        </label>
      </div>
      <p class="secondary my-4 text-sm">1초부터 24시간까지 지정할 수 있어요.</p>
      <div class="flex flex-wrap gap-2">
        {#each [3, 5, 8, 10, 15] as m (m)}
          <button type="button" class="pill" onclick={() => setTime(m * 60)}>{m}분</button>
        {/each}
      </div>
      <button class="primary mt-6 w-full" disabled={!total || total > 86400 || ui.busy}>적용하기</button>
    </form>
  </Modal>
{:else if modal === 'maps'}
  <Modal title="장소 설정" {close}>
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <b class="text-gold">{places.length - excluded.length} / {places.length}곳</b>
      {#if host}
        <div class="flex flex-wrap gap-2">
          <button class="pill" onclick={() => (excluded = [...expansionIds])}>기본만 선택하기</button>
          <button class="pill" onclick={() => (excluded = [])}>전체 선택</button>
          <button class="pill" onclick={() => (excluded = places.map((p) => p.id))}>전체 해제</button>
        </div>
      {/if}
    </div>
    <p class="secondary mb-2 text-sm" aria-live="polite">
      {excluded.length === places.length
        ? '장소를 한 곳 이상 선택해 주세요.'
        : '선택한 장소 중 한 곳에서 게임이 시작돼요.'}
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
          {#if expansionIds.includes(p.id)}<small class="text-gold">확장팩</small>{/if}
          {#if excluded.includes(p.id)}<small class="secondary ml-auto">제외</small>{/if}
        </label>
      {/each}
    </div>
    <button
      class="primary mt-4 w-full"
      disabled={ui.busy || (host && excluded.length === places.length)}
      onclick={() => (host ? configure({ excluded, pinned: null }) : close())}
    >
      {host ? '적용하기' : '닫기'}
    </button>
  </Modal>
{/if}
