import { Trans } from '@lingui/react/macro'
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
  return (
    <aside className="language-dock" aria-label="Language">
      <span>
        <Trans>Language</Trans>
      </span>
      <div className="language-switcher">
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
    </aside>
  )
}
