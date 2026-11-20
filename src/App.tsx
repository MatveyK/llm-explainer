import { useEffect, useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { AttentionChapter } from './chapters/AttentionChapter'
import { ConclusionChapter } from './chapters/ConclusionChapter'
import { EmbeddingsChapter } from './chapters/EmbeddingsChapter'
import { GenerationChapter } from './chapters/GenerationChapter'
import { IntroductionChapter } from './chapters/IntroductionChapter'
import { TokensChapter } from './chapters/TokensChapter'
import { TrainingChapter } from './chapters/TrainingChapter'
import { LanguageSwitcher } from './components/LanguageSwitcher'
import { GlobalModelLoadingIndicator } from './components/GlobalModelLoadingIndicator'
import { PageTitle } from './components/PageTitle'
import { activateLocale, getInitialLocale } from './i18n'
import type { AppLocale } from './i18n'
import { preloadModels } from './lib/preloadModels'
import './App.css'

export function App() {
  const [locale, setLocale] = useState<AppLocale>(() => getInitialLocale())

  useEffect(() => {
    void preloadModels(locale)
  }, [locale])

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
      <GlobalModelLoadingIndicator locale={locale} />

      <article className="article-shell" aria-labelledby="app-title">
        <header className="site-header" aria-label="Site">
          <a className="site-wordmark" href="#top">
            <Trans>LLM Explainer</Trans>
          </a>
          <nav className="site-nav" aria-label="Chapters">
            <a href="#introduction">
              <Trans>Introduction</Trans>
            </a>
            <a href="#generation">
              <Trans>Token generation</Trans>
            </a>
            <a href="#training">
              <Trans>Data and Training</Trans>
            </a>
            <a href="#tokens">
              <Trans>Tokenization</Trans>
            </a>
            <a href="#embeddings">
              <Trans>Word embeddings</Trans>
            </a>
            <a href="#attention">
              <Trans>Attention</Trans>
            </a>
            <a href="#conclusion">
              <Trans>Conclusion</Trans>
            </a>
          </nav>
        </header>

        <PageTitle />
        <IntroductionChapter />
        <GenerationChapter />
        <TrainingChapter />
        <TokensChapter />
        <EmbeddingsChapter />
        <AttentionChapter />
        <ConclusionChapter />
      </article>
    </main>
  )
}
