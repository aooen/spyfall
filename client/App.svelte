<script lang="ts">
  import { onMount } from 'svelte'
  import { gameRulesFor, localeNames } from '../i18n'
  import { chooseLocale, locale, t } from './i18n.svelte'
  import Languages from '@lucide/svelte/icons/languages'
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
    document.documentElement.lang = locale.current
    document.title = t('pageTitle')
  })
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
<div inert={!!ui.fatal || (ui.entered && ui.refreshing)} class="relative">
  {#if !active}
    <header class="nav flex items-center justify-between">
      <div class="brand flex items-center gap-2">
        <img src="./mark.svg" width="35" height="31" alt="" />SPYFALL
      </div>
      <button class="pill" onclick={() => (help = true)}><BookOpen size={16} /> {t('howToPlay')}</button>
    </header>
  {/if}
  {#if welcome}
    <main class="welcome-screen flex flex-col items-center text-center">
      <img class="agent" alt="" src="./agent.svg" width="480" height="278" fetchpriority="high" />
      <h1 class="wordmark"><span>{t('wordmark')}</span></h1>
      <p class="tagline">{t('tagline')}</p>
      <form class="entry w-full text-left" onsubmit={enter}>
        <label for="nickname" class="field-label">{t('playerName')}</label>
        <div class="field">
          <UserRound size={21} strokeWidth={1.9} />
          <input
            id="nickname"
            maxlength="12"
            placeholder={t('namePrompt')}
            autocomplete="off"
            bind:value={name}
            enterkeyhint="go"
            required
            pattern=".*\S.*"
          />
          <span class="counter">{name.length} / 12</span>
        </div>
        <button type="submit" disabled={ui.busy || ui.refreshing} class="primary cta mt-4 w-full">
          {t('browseRooms')}
          <ArrowRight size={21} strokeWidth={2.5} />
        </button>
      </form>
      <label class="mt-5 inline-flex items-center gap-2 text-sm text-slate-300">
        <Languages size={18} />
        <select
          class="py-2"
          aria-label={t('language')}
          value={locale.current}
          onchange={(e) => chooseLocale(e.currentTarget.value)}
        >
          {#each Object.entries(localeNames) as [code, label] (code)}
            <option lang={code} value={code}>{label}</option>
          {/each}
        </select>
      </label>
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
    <Modal title={t('howToPlay')} close={() => (help = false)}>
      <ol class="rules space-y-5">
        {#each gameRulesFor(locale.current) as rule (rule.title)}
          <li><strong>{rule.title}</strong>{rule.text}</li>
        {/each}
      </ol>
      <button class="primary mt-6 w-full" onclick={() => (help = false)}>{t('gotIt')}</button>
    </Modal>
  {/if}
</div>
{#if ui.fatal}
  <div class="sync fixed inset-0 z-50 flex items-center justify-center px-8 text-center" role="status">
    {ui.fatal}
  </div>
{/if}
{#if ui.unavailable}
  <div class="toast" role="status">{t('reconnecting')}</div>
{:else if ui.message}
  <div class="toast" role="alert">{ui.message}</div>
{/if}
