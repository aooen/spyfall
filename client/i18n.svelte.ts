import { defaultLocale, localeNames, matchLocale, messages, placesFor, jobName } from '../i18n'
import type english from '../locales/en.json'

const preferenceKey = 'spyfall.locale'

function initialLocale() {
  if (typeof document === 'undefined') return defaultLocale
  try {
    const saved = localStorage.getItem(preferenceKey)
    if (saved && Object.hasOwn(localeNames, saved)) return saved
  } catch {
    // Storage is optional for language detection.
  }
  return matchLocale(document.documentElement.lang || navigator.languages.join(','))
}

export const locale = $state({ current: initialLocale() })

export function chooseLocale(value: string) {
  if (!Object.hasOwn(localeNames, value)) return
  locale.current = value
  try {
    localStorage.setItem(preferenceKey, value)
  } catch {
    // Keep using this language until the next page load.
  }
}

export function t(key: keyof typeof english, values?: Record<string, string | number>) {
  const message = messages(locale.current)[key]
  if (!values) return message
  return message.replace(/\{(\w+)\}/g, (token, name: string) => String(values[name] ?? token))
}

export const localePlaces = () => placesFor(locale.current)
export const placeName = (id?: string | null) => localePlaces().find((p) => p.id === id)?.name ?? t('random')
export const localizedJob = (place: string | undefined, job: string) => jobName(locale.current, place, job)
