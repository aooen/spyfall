import { expect, test } from 'bun:test'
import { defaultLocale, localeNames, matchLocale, messages, placesFor } from '../i18n'
import { places } from '../shared'

test('browser preference takes priority over the configured fallback', () => {
  expect(matchLocale('en-US, ko-KR;q=0.7', 'ko')).toBe('en')
  expect(matchLocale('en;q=0.2, KO-kr;q=0.9', 'en')).toBe('ko')
  expect(matchLocale('ko;q=0, en-US;q=0.7', 'ko')).toBe('en')
  expect(matchLocale('zz, *;q=0.5', 'ko')).toBe('ko')
  expect(matchLocale('')).toBe(defaultLocale)
})

test('all languages preserve location IDs, jobs and message keys', () => {
  for (const locale of Object.keys(localeNames)) {
    expect(Object.keys(messages(locale)).sort()).toEqual(Object.keys(messages('en')).sort())
    expect(placesFor(locale).map((p) => [p.id, p.jobs.length])).toEqual(
      places.map((p) => [p.id, p.jobs.length]),
    )
  }
})
