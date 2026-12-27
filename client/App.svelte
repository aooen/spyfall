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
      <div class="flex items-center gap-2">
        <button class="pill" onclick={() => (help = true)}><BookOpen size={16} /> {t('howToPlay')}</button>
        {#if welcome}
          <a
            class="pill github"
            href="https://github.com/aooen/spyfall"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('githubRepo')}
            title={t('githubRepo')}
          >
            <svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path
                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.65 7.65 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
              />
            </svg>
          </a>
        {/if}
      </div>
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
