<script lang="ts">
  import { onMount } from 'svelte'
  import BookOpen from '@lucide/svelte/icons/book-open'
  import UserRound from '@lucide/svelte/icons/user-round'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import { startSync, ui, send } from './session.svelte'
  import Modal from './Modal.svelte'
  import Rooms from './Rooms.svelte'
  import Lobby from './Lobby.svelte'
  import Game from './Game.svelte'

  let help = $state(false)
  let name = $state('')
  const room = $derived(ui.state?.room)
  const me = $derived(ui.state?.me)
  const active = $derived(!!room && room.phase !== 'lobby')
  const welcome = $derived(!ui.entered || !me)

  onMount(startSync)
  $effect(() => {
    if (active) help = false
  })
  async function enter(event: SubmitEvent) {
    event.preventDefault()
    if (name.trim() && (await send({ type: 'name', name }))) name = ''
  }
</script>

{#if !active}
  <div class="night" class:welcome aria-hidden="true">
    <div class="skyline"></div>
  </div>
{/if}
<div class:covered={ui.covering} inert={ui.covering} class="relative">
  {#if !active}
    <header class="nav flex items-center justify-between">
      <div class="brand flex items-center gap-2">
        <img src="./mark.svg" width="35" height="31" alt="" />SPYFALL
      </div>
      <button class="pill" onclick={() => (help = true)}><BookOpen size={16} /> 게임 방법</button>
    </header>
  {/if}
  {#if welcome}
    <main class="welcome-screen flex flex-col items-center text-center">
      <img class="agent" alt="" src="./agent.svg" width="480" height="278" fetchpriority="high" />
      <h1 class="wordmark"><span>스파이폴</span></h1>
      <p class="tagline">대화 속에 숨은 스파이를 찾아보세요</p>
      <form class="entry w-full text-left" onsubmit={enter}>
        <label for="nickname" class="field-label">플레이어 이름</label>
        <div class="field">
          <UserRound size={21} strokeWidth={1.9} />
          <input
            id="nickname"
            maxlength="12"
            placeholder="이름을 입력해 주세요"
            autocomplete="off"
            bind:value={name}
            enterkeyhint="go"
            required
            pattern=".*\S.*"
          />
          <span class="counter">{name.length} / 12</span>
        </div>
        <button type="submit" disabled={ui.busy} class="primary cta mt-4 w-full">
          방 목록 보기 <ArrowRight size={21} strokeWidth={2.5} />
        </button>
      </form>
    </main>
  {:else if me && !room}
    <Rooms {me} rooms={ui.state?.rooms ?? []} />
  {:else if room && me}
    {#if active}
      {#key room.roundId}<Game {me} {room} />{/key}
    {:else}
      <Lobby {me} {room} />
    {/if}
  {/if}
  {#if help}
    <Modal title="게임 방법" close={() => (help = false)}>
      <ol class="rules space-y-5">
        <li>
          <strong>같은 방에 모여요</strong>3명 이상이 각자 휴대폰으로 참여해요. 방장이 설정을 정하고 게임을
          시작해요.
        </li>
        <li>
          <strong>역할을 혼자 확인해요</strong>시민은 장소를 알고 스파이는 몰라요. 바보는 다른 장소를 안내받은
          시민 팀이에요.
        </li>
        <li>
          <strong>말로 질문을 주고받아요</strong>장소를 직접 말하지 않고 상대가 같은 장소에 있는지 추리해요.
          스파이는 정체를 숨기고 장소를 알아내세요.
        </li>
        <li>
          <strong>익명 투표로 스파이를 찾아요</strong>스파이를 제외한 모두가 투표해요. 공동 1위가 나오면
          그중에서 재투표해요.
        </li>
        <li>
          <strong>마지막 추측으로 승부를 가려요</strong>지목된 스파이가 장소를 틀려야 시민 팀이 이겨요. 장소를
          맞히거나 다른 사람이 지목되면 스파이 팀이 이겨요.
        </li>
      </ol>
      <button class="primary mt-6 w-full" onclick={() => (help = false)}>확인했어요</button>
    </Modal>
  {/if}
</div>
{#if ui.covering}
  <div class="sync fixed inset-0 z-50 flex items-center justify-center px-8 text-center" role="status">
    {ui.fatal || (ui.unavailable ? '최신 상태를 다시 확인하고 있어요…' : '잠시만 기다려 주세요…')}
  </div>
{/if}
{#if ui.message}
  <div class="toast" role="alert">{ui.message}</div>
{/if}
