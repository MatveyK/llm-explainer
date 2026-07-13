import { useEffect, useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { activateLocale, getInitialLocale, supportedLocales } from './i18n'
import type { AppLocale } from './i18n'
import './App.css'

type TransformersStatus = 'loading' | 'ready' | 'error'

export function App() {
  const [status, setStatus] = useState<TransformersStatus>('loading')
  const [locale, setLocale] = useState<AppLocale>(() => getInitialLocale())

  useEffect(() => {
    let isMounted = true

    async function loadTransformers() {
      try {
        const { env } = await import('@huggingface/transformers')
        env.allowLocalModels = false

        if (isMounted) {
          setStatus('ready')
        }
      } catch (error) {
        console.error('Failed to load Transformers.js', error)

        if (isMounted) {
          setStatus('error')
        }
      }
    }

    void loadTransformers()

    return () => {
      isMounted = false
    }
  }, [])

  if (status === 'loading') {
    return (
      <main className="app loading-screen" aria-busy="true">
        <p className="loading-text">Loading...</p>
      </main>
    )
  }

  if (status === 'error') {
    return (
      <main className="app">
        <section className="panel" aria-labelledby="app-title">
          <p className="eyebrow">React + TypeScript + Vite</p>
          <h1 id="app-title">LLM Explainer</h1>
          <p className="summary">
            Transformers.js could not be loaded. Check the console for details
            and try refreshing the page.
          </p>
        </section>
      </main>
    )
  }

  async function changeLocale(nextLocale: AppLocale) {
    if (nextLocale === locale) {
      return
    }

    await activateLocale(nextLocale)
    setLocale(nextLocale)
  }

  return (
    <main className="app">
      <section className="panel" aria-labelledby="app-title">
        <div className="panel-header">
          <p className="eyebrow">React + TypeScript + Vite</p>
          <div className="language-switcher" aria-label="Language">
            {supportedLocales.map((supportedLocale) => (
              <button
                aria-pressed={supportedLocale === locale}
                className="language-button"
                key={supportedLocale}
                onClick={() => void changeLocale(supportedLocale)}
                type="button"
              >
                {supportedLocale.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <h1 id="app-title">LLM Explainer</h1>
        <p className="summary">
          <Trans>
            A starter app is ready with Transformers.js installed and imported.
            You can now add browser-side model pipelines when you are ready to
            build the explainer experience.
          </Trans>
        </p>
      </section>
    </main>
  )
}
