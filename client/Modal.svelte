<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import X from '@lucide/svelte/icons/x'
  import { t } from './i18n.svelte'
  let { title, close, children }: { title: string; close: () => void; children: Snippet } = $props()
  let dialog: HTMLDialogElement
  onMount(() => {
    dialog.showModal()
    return () => dialog?.close()
  })
</script>

<dialog
  bind:this={dialog}
  aria-label={title}
  oncancel={(e) => {
    e.preventDefault()
    close()
  }}
>
  <div class="mb-5 flex items-center justify-between gap-2">
    <h2 class="text-[22px] font-extrabold">{title}</h2>
    <button class="icon-button -mr-2" aria-label={t('close')} onclick={close}><X size={22} /></button>
  </div>
  {@render children()}
</dialog>
