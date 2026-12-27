<script lang="ts">
  import Modal from './Modal.svelte'
  import { t } from './i18n.svelte'
  import { send, ui } from './session.svelte'
  import type { Action } from '../shared'
  let {
    title,
    detail,
    label,
    action,
    close,
    danger = false,
  }: {
    title: string
    detail: string
    label: string
    action: Action
    close: () => void
    danger?: boolean
  } = $props()
</script>

<Modal {title} {close}>
  <p class="secondary mb-6">{detail}</p>
  <div class="flex gap-3">
    <button class="sub flex-1" onclick={close}>{t('cancel')}</button>
    <button
      class="primary flex-[1.5]"
      class:danger
      disabled={ui.busy}
      onclick={async () => {
        await send(action)
        close()
      }}
    >
      {label}
    </button>
  </div>
</Modal>
