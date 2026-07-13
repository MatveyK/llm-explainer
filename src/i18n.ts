import { i18n } from '@lingui/core'
import type { Messages } from '@lingui/core'

export const supportedLocales = ['en', 'fr'] as const
export const defaultLocale = 'en'

export type AppLocale = (typeof supportedLocales)[number]

const localeStorageKey = 'llm-explainer-locale'

const catalogs: Record<AppLocale, () => Promise<{ messages: Messages }>> = {
  en: () => import('./locales/en/messages.po'),
  fr: () => import('./locales/fr/messages.po'),
}

export function getInitialLocale(): AppLocale {
  const savedLocale = localStorage.getItem(localeStorageKey)

  if (isSupportedLocale(savedLocale)) {
    return savedLocale
  }

  return defaultLocale
}

export async function activateLocale(locale: AppLocale) {
  const { messages } = await catalogs[locale]()

  i18n.load(locale, messages)
  i18n.activate(locale)
  document.documentElement.lang = locale
  localStorage.setItem(localeStorageKey, locale)
}

function isSupportedLocale(locale: string | null): locale is AppLocale {
  return supportedLocales.includes(locale as AppLocale)
}
