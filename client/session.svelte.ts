import type { Action, Command, State } from '../shared'
import { locale, t } from './i18n.svelte'

export type Joined = NonNullable<State['room']>
export function clock(seconds: number) {
  const digits = [Math.floor(seconds / 60) % 60, seconds % 60]
  if (seconds >= 3600) digits.unshift(Math.floor(seconds / 3600))
  return digits.map((n) => String(n).padStart(2, '0')).join(':')
}

function randomHex(size: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(size)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}

export const ui = $state({
  state: null as State | null,
  entered: false,
  busy: false,
  refreshing: true,
  unavailable: false,
  fatal: '',
  message: '',
  now: Date.now(),
})

let token = ''
let offset = 0
let lastResponse = 0
let request: AbortController | undefined
let timer: ReturnType<typeof setTimeout>
let messageTimer: ReturnType<typeof setTimeout>
let generation = 0
let lastTick = Date.now()

export function notify(message: string) {
  clearTimeout(messageTimer)
  ui.message = message
  messageTimer = setTimeout(() => {
    ui.message = ''
  }, 3200)
}

function accept(next: State) {
  const prev = ui.state?.room
  const room = next.room
  lastResponse = Date.now()
  offset = next.now - lastResponse
  ui.now = next.now
  ui.state = next
  ui.unavailable = false
  ui.refreshing = false
  if (room) ui.entered = true
  if (!next.me) ui.entered = false
  if (prev?.id !== room?.id || prev?.phase !== room?.phase || prev?.vote?.voteRound !== room?.vote?.voteRound)
    window.scrollTo(0, 0)
}

async function connect(body?: string, wait = false) {
  const controller = new AbortController()
  request = controller
  const started = Date.now()
  const timeout = setTimeout(() => controller.abort(), wait ? 11500 : 5000)
  try {
    const res = await fetch(
      body ? './api/action' : './api/state' + (wait ? '?since=' + ui.state!.version : ''),
      {
        method: body ? 'POST' : 'GET',
        body,
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
          'Accept-Language': locale.current,
        },
      },
    )
    if (res.status >= 500) throw new Error('Unavailable')
    const data: State & { error?: string } = await res.json()
    if (controller.signal.aborted || (!data.now && !data.error)) throw new Error('Invalid response')
    // Server wait time is intentional. Network delay and a suspended browser are not.
    const travel = Date.now() - started - Number(res.headers.get('X-Wait-Ms') || 0)
    if (!data.error) {
      if (travel > 1800 || travel < -500) throw new Error('Stale snapshot')
      data.now += Math.max(0, Math.round(travel / 2))
      if (data.room?.deadline && data.room.deadline <= data.now) throw new Error('Expired phase')
    }
    return data
  } finally {
    clearTimeout(timeout)
    if (request === controller) request = undefined
  }
}

function cancel() {
  clearTimeout(timer)
  generation++
  request?.abort()
  ui.busy = false
}
function schedule(delay = 0, wait = true) {
  clearTimeout(timer)
  if (document.hidden || ui.fatal) return
  timer = setTimeout(() => void poll(wait), delay)
}
async function poll(wait: boolean) {
  const current = generation
  try {
    const data = await connect(undefined, wait)
    if (generation !== current) return
    if (data.error) throw new Error(data.error)
    accept(data)
    if (ui.entered) schedule(20)
  } catch {
    if (generation !== current) return
    ui.unavailable = ui.refreshing = true
    schedule(1200, false)
  }
}

// Only one in-flight update per device. A retry uses the original action key and phase.
export async function send(action: Action): Promise<boolean> {
  if (ui.busy || ui.refreshing || ui.fatal) return false
  const room = ui.state?.room
  const command: Command = {
    action,
    key: randomHex(16),
    roomId: room?.id ?? null,
    roundId: room?.roundId ?? null,
    phase: room?.phase ?? null,
    revision: room?.revision,
    ballotVersion: room?.vote?.ballotVersion,
  }
  cancel()
  const current = generation
  ui.busy = true
  let success = false
  for (let i = 0; i < 2; i++) {
    try {
      const data = await connect(JSON.stringify(command))
      if (generation !== current) return false
      if (data.error) notify(data.error)
      else {
        if (action.type === 'name') ui.entered = true
        accept(data)
        success = true
      }
      break
    } catch {
      if (generation !== current) return false
      ui.refreshing = ui.unavailable = true
      if (i === 1) notify(t('retry'))
    }
  }
  ui.busy = false
  if (!success || ui.entered) schedule(10, success)
  return success
}

export function rename() {
  cancel()
  ui.entered = false
}

function resume() {
  cancel()
  ui.refreshing = true
  if (!document.hidden) schedule(0, false)
}

export function startSync() {
  try {
    const stored = localStorage.getItem('spyfall.token')
    token = stored && /^[a-f0-9]{64}$/.test(stored) ? stored : randomHex(32)
    localStorage.setItem('spyfall.token', token)
  } catch {
    ui.fatal = t('allowStorage')
    return
  }
  resume()
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pageshow', resume)
  window.addEventListener('pagehide', resume)
  window.addEventListener('online', resume)
  window.addEventListener('offline', resume)
  function onStorage(e: StorageEvent) {
    if ((e.key === 'spyfall.token' || e.key === null) && localStorage.getItem('spyfall.token') !== token)
      location.reload()
  }
  window.addEventListener('storage', onStorage)
  const tick = setInterval(() => {
    const now = Date.now()
    const gap = now - lastTick
    lastTick = now
    if (document.hidden || ui.refreshing || !ui.entered) return
    ui.now = now + offset
    const end = ui.state?.room?.deadline
    if (gap > 1800 || gap < 0 || now - lastResponse > 10_000) resume()
    else if (end && ui.now > end + 250 && !ui.busy) resume()
  }, 100)
  return () => {
    clearInterval(tick)
    clearTimeout(messageTimer)
    window.removeEventListener('storage', onStorage)
    cancel()
    document.removeEventListener('visibilitychange', resume)
    window.removeEventListener('pageshow', resume)
    window.removeEventListener('pagehide', resume)
    window.removeEventListener('online', resume)
    window.removeEventListener('offline', resume)
  }
}
