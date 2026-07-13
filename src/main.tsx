import React from 'react'
import ReactDOM from 'react-dom/client'
import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { App } from './App'
import { activateLocale, getInitialLocale } from './i18n'
import './style.css'

async function bootstrap() {
  await activateLocale(getInitialLocale())

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <I18nProvider i18n={i18n}>
        <App />
      </I18nProvider>
    </React.StrictMode>,
  )
}

void bootstrap()
