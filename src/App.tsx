import { useEffect, useState } from 'react'
import { AttentionChapter } from './chapters/AttentionChapter'
import { ConclusionChapter } from './chapters/ConclusionChapter'
import { EmbeddingsChapter } from './chapters/EmbeddingsChapter'
import { GenerationChapter } from './chapters/GenerationChapter'
import { IntroductionChapter } from './chapters/IntroductionChapter'
import { ModelMapChapter } from './chapters/ModelMapChapter'
import { TokensChapter } from './chapters/TokensChapter'
import { TrainingChapter } from './chapters/TrainingChapter'
import { showChaptersFiveAndSix } from './chapters/visibility'
import { LanguageSwitcher } from './components/LanguageSwitcher'
import { ContentsNav } from './components/ContentsNav'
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
      <GlobalModelLoadingIndicator locale={locale} />

      <article className="article-shell" aria-labelledby="app-title">
        <header className="site-header">
          <ContentsNav />
          <LanguageSwitcher locale={locale} onLocaleChange={changeLocale} />
        </header>

        <PageTitle />
        <IntroductionChapter />
        <GenerationChapter />
        <TrainingChapter />
        <TokensChapter />
        <EmbeddingsChapter />
        {showChaptersFiveAndSix ? (
          <>
            <AttentionChapter />
            <ConclusionChapter />
          </>
        ) : <ModelMapChapter locale={locale} />}
      </article>
    </main>
  )
}
