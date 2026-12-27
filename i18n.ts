import catalogs from './locales'
import { places, type Team } from './shared'

type Catalog = typeof catalogs.en
const languages: Record<string, Catalog> = catalogs
export const localeNames = Object.fromEntries(
  Object.entries(languages).map(([id, { strings }]) => [id, strings.languageName]),
)

function supported(tag: string) {
  let code = tag.trim().toLowerCase()
  while (code) {
    if (Object.hasOwn(languages, code)) return code
    code = code.substring(0, code.lastIndexOf('-'))
  }
}

export const defaultLocale = supported(process.env.PUBLIC_DEFAULT_LOCALE || 'en') ?? 'en'

// A language range can have a quality weight. Keep browser order for ties.
export function matchLocale(header: string, fallback = defaultLocale) {
  const choices = header
    .split(',')
    .map((range) => {
      const [tag, parameter] = range.split(';')
      const weight = parameter === undefined ? 1 : Number(parameter.match(/^\s*q\s*=\s*([\d.]+)\s*$/i)?.[1])
      return { locale: supported(tag), weight }
    })
    .filter((c) => c.locale && c.weight > 0 && c.weight <= 1)
  return choices.sort((a, b) => b.weight - a.weight)[0]?.locale ?? fallback
}

const catalog = (locale: string) => languages[supported(locale) ?? defaultLocale]
export const messages = (locale: string): Record<string, string> => catalog(locale).strings
export const placesFor = (locale: string) => catalog(locale).places

// Existing persisted cards store the original Korean job. Resolve it in the same
// location before translating, so switching languages never deals another card.
export function jobName(locale: string, id: string | undefined, job: string) {
  const index = places.find((p) => p.id === id)?.jobs.indexOf(job) ?? -1
  return placesFor(locale).find((p) => p.id === id)?.jobs[index] ?? job
}

export function gameRulesFor(locale: string) {
  const m = messages(locale)
  return [1, 2, 3, 4, 5].map((i) => ({ title: m['rule' + i + 'Title'], text: m['rule' + i + 'Text'] }))
}

export function roleMessage(locale: string, role: 'citizen' | 'spy' | 'fool', team: Team) {
  const key =
    role === 'citizen'
      ? 'resultCitizen'
      : role === 'spy'
        ? 'resultSpy'
        : team === 'fools'
          ? 'resultFoolAlone'
          : 'resultFoolWithSpies'
  return messages(locale)[key]
}
