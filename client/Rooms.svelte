<script lang="ts">
  import Pencil from '@lucide/svelte/icons/pencil'
  import Plus from '@lucide/svelte/icons/plus'
  import Users from '@lucide/svelte/icons/users'
  import DoorOpen from '@lucide/svelte/icons/door-open'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import Crown from '@lucide/svelte/icons/crown'
  import Modal from './Modal.svelte'
  import { ui, rename, send } from './session.svelte'
  import { type Player, type Summary } from '../shared'
  import { t } from './i18n.svelte'

  let { me, rooms }: { me: Player; rooms: Summary[] } = $props()
  let creating = $state(false)
  let name = $state('')
  async function create(event: SubmitEvent) {
    event.preventDefault()
    if (name.trim()) await send({ type: 'create', name })
  }
</script>

<main class="page">
  <div class="mb-7 flex flex-wrap items-center justify-between gap-3">
    <h1>{t('rooms')}</h1>
    <button class="pill" aria-label={t('rename')} onclick={rename}>{me.name} <Pencil size={14} /></button>
  </div>
  {#if rooms.length}
    <p class="secondary mb-3 text-sm">{t('availableRooms')} <b class="text-gold">{rooms.length}</b></p>
    <div class="space-y-3">
      {#each rooms as room (room.id)}
        <button
          class="panel flex w-full items-center gap-3.5 text-left hover:border-slate-500"
          disabled={ui.busy}
          onclick={() => send({ type: 'join', id: room.id })}
        >
          <span class="tile"><DoorOpen size={23} /></span>
          <span class="min-w-0 flex-1">
            <b class="block text-lg">{room.name}</b>
            <span class="secondary mt-1 flex flex-wrap items-center gap-x-1.5 text-sm">
              <Crown size={15} />{room.host}<Users size={15} class="ml-2" />{t('playerCount', {
                count: room.count,
              })}
            </span>
          </span>
          <ChevronRight class="secondary" size={21} />
        </button>
      {/each}
    </div>
  {:else}
    <section class="panel flex flex-col items-center py-14 text-center">
      <div class="tile mb-4"><DoorOpen /></div>
      <h2>{t('emptyRooms')}</h2>
      <p class="secondary mt-2 text-[15px]">{t('createHint')}</p>
    </section>
  {/if}
  <div class="sticky-action">
    <button class="primary w-full" onclick={() => (creating = true)}>
      <Plus size={21} />{t('createRoom')}
    </button>
  </div>
</main>
{#if creating}
  <Modal title={t('createRoom')} close={() => (creating = false)}>
    <form onsubmit={create}>
      <label for="roomName" class="field-label">{t('roomName')}</label>
      <div class="field">
        <input
          id="roomName"
          bind:value={name}
          placeholder={t('roomPrompt')}
          maxlength="30"
          autocomplete="off"
          required
          pattern=".*\S.*"
        />
        <span class="counter">{name.length} / 30</span>
      </div>
      <button class="primary mt-5 w-full" disabled={ui.busy || !name.trim()}>{t('create')}</button>
    </form>
  </Modal>
{/if}
