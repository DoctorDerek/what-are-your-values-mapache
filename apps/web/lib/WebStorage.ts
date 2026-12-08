import {
  resolveLocale,
  type SupportedLocale,
} from "@game/data/src/LocaleRegistry"
import { StorageAdapter } from "@game/machines/src/StorageAdapter"

export const webStorage: StorageAdapter = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
}

const INTRODUCTION_LOCALE = "wayvm:introduction-locale"

export function resolveWebLocale(routeLocale?: SupportedLocale) {
  let explicitLocale: string | null
  try {
    explicitLocale = webStorage.getItem(INTRODUCTION_LOCALE)
  } catch {
    explicitLocale = null
  }
  return resolveLocale({
    explicitLocale,
    routeLocale,
    preferredLanguages: navigator.languages,
  })
}

export function rememberIntroductionLocale(locale: SupportedLocale | null) {
  try {
    if (locale === null) localStorage.removeItem(INTRODUCTION_LOCALE)
    else webStorage.setItem(INTRODUCTION_LOCALE, locale)
  } catch {
    return
  }
}
