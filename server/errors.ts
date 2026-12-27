import { messages } from '../i18n'
import type english from '../locales/en.json'

export type ErrorKey = Extract<keyof typeof english, `error${string}`>

export class GameError extends Error {
  constructor(readonly key: ErrorKey) {
    super(key)
  }
}

export function publicError(error: unknown, locale: string) {
  return error instanceof GameError ? messages(locale)[error.key] : undefined
}
