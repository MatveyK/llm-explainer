import { useLingui } from '@lingui/react/macro'
import { supportedLocales } from '../i18n'
import type { AppLocale } from '../i18n'

type LanguageSwitcherProps = {
  locale: AppLocale
  onLocaleChange: (locale: AppLocale) => void | Promise<void>
}

export function LanguageSwitcher({
  locale,
  onLocaleChange,
}: LanguageSwitcherProps) {
  const { t } = useLingui()
  return (
    <div className="language-switcher" role="group" aria-label={t`Language`}>
      {supportedLocales.map((supportedLocale) => (
        <button
          aria-pressed={supportedLocale === locale}
          className="language-button"
          key={supportedLocale}
          onClick={() => void onLocaleChange(supportedLocale)}
          type="button"
        >
          {supportedLocale.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
