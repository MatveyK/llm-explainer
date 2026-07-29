import { useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { AttentionChapter } from './chapters/Chapter3Attention'
import { EmbeddingsChapter } from './chapters/Chapter2Embeddings'
import { GenerationChapter } from './chapters/Chapter4Generation'
import { IntroductionChapter } from './chapters/Chapter0Introduction'
import { LimitsChapter } from './chapters/LimitsChapter'
import { TokensChapter } from './chapters/Chapter1Tokens'
import { LanguageSwitcher } from './components/LanguageSwitcher'
import { PageTitle } from './components/PageTitle'
import { activateLocale, getInitialLocale } from './i18n'
import type { AppLocale } from './i18n'
import './App.css'

export function App() {
  const [locale, setLocale] = useState<AppLocale>(() => getInitialLocale())

  async function changeLocale(nextLocale: AppLocale) {
    if (nextLocale === locale) {
      return
    }

    await activateLocale(nextLocale)
    setLocale(nextLocale)
  }

  return (
    <main className="app">
      <LanguageSwitcher locale={locale} onLocaleChange={changeLocale} />

      <article className="article-shell" aria-labelledby="app-title">
        <header className="site-header" aria-label="Site">
          <a className="site-wordmark" href="#top">
            <Trans>LLM Explainer</Trans>
          </a>
          <nav className="site-nav" aria-label="Chapters">
            <a href="#introduction">
              <Trans>Introduction</Trans>
            </a>
            <a href="#tokens">
              <Trans>Tokens</Trans>
            </a>
            <a href="#embeddings">
              <Trans>Embeddings</Trans>
            </a>
            <a href="#attention">
              <Trans>Attention</Trans>
            </a>
            <a href="#generation">
              <Trans>Generation</Trans>
            </a>
          </nav>
        </header>

        <PageTitle />
        <IntroductionChapter />
        <TokensChapter />
        <EmbeddingsChapter />
        <AttentionChapter />
        <GenerationChapter />
        <LimitsChapter />
      </article>
    </main>
  )
}
