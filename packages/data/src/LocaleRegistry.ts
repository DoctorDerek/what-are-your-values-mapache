export const CANDIDATE_LOCALES = [
  "en",
  "zh-Hans",
  "ru",
  "es-MX",
  "pt-BR",
  "de",
  "ko",
  "fr",
  "ja",
  "tr",
  "pl",
  "zh-Hant",
  "es-ES",
  "it",
  "th",
] as const

export type CandidateLocale = (typeof CANDIDATE_LOCALES)[number]
export const DEFAULT_LOCALE = "en" as const

export function defineShippedLocales<
  const Locales extends readonly CandidateLocale[],
>(locales: Locales) {
  if (
    !locales.includes(DEFAULT_LOCALE) ||
    new Set(locales).size !== locales.length
  )
    throw new Error(
      "Shipped locales must include English and contain no duplicates",
    )
  return Object.freeze(locales)
}

export const SHIPPED_LOCALES = defineShippedLocales([
  DEFAULT_LOCALE,
  "es-MX",
] as const)
export type SupportedLocale = (typeof SHIPPED_LOCALES)[number]

export const LOCALE_LANGUAGE_TAGS = {
  en: "en-US",
  "es-MX": "es-MX",
} as const satisfies Record<SupportedLocale, string>

function canonicalizeLanguageTag(languageTag: string | null | undefined) {
  if (!languageTag) return null
  try {
    return Intl.getCanonicalLocales(languageTag)[0] ?? null
  } catch {
    return null
  }
}

type LocaleResolutionOptions<Locale extends CandidateLocale> = {
  readonly explicitLocale?: string | null
  readonly routeLocale?: string | null
  readonly preferredLanguages?: readonly string[]
  readonly shippedLocales?: readonly (Locale | typeof DEFAULT_LOCALE)[]
}

export function resolveLocale(
  options?: LocaleResolutionOptions<SupportedLocale>,
): SupportedLocale
export function resolveLocale<Locale extends CandidateLocale>(
  options: LocaleResolutionOptions<Locale> & {
    readonly shippedLocales: readonly (Locale | typeof DEFAULT_LOCALE)[]
  },
): Locale | typeof DEFAULT_LOCALE
export function resolveLocale({
  explicitLocale,
  routeLocale,
  preferredLanguages = [],
  shippedLocales = SHIPPED_LOCALES,
}: LocaleResolutionOptions<CandidateLocale> = {}): CandidateLocale {
  const match = (tag: string | null) =>
    shippedLocales.find(
      (locale) =>
        locale === tag ||
        (locale === DEFAULT_LOCALE && tag === LOCALE_LANGUAGE_TAGS.en),
    )
  const selected =
    match(canonicalizeLanguageTag(explicitLocale)) ??
    match(canonicalizeLanguageTag(routeLocale))
  if (selected) return selected
  const preferences = preferredLanguages.map(canonicalizeLanguageTag)
  for (const tag of preferences) {
    const direct = match(tag === "es-419" ? LOCALE_LANGUAGE_TAGS["es-MX"] : tag)
    if (direct) return direct
  }
  for (const tag of preferences) {
    const baseMatch = match(tag?.split("-")[0] ?? null)
    if (baseMatch) return baseMatch
  }
  return DEFAULT_LOCALE
}
