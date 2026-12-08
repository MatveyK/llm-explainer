import { useEffect } from 'react'
import { useLingui } from '@lingui/react/macro'

export function PageTitle() {
  const { t } = useLingui()
  const title = t`Behind Large Language Models`

  useEffect(() => {
    document.title = title
  }, [title])

  return (
    <header className="page-title" id="top">
      <h1 id="app-title">{title}</h1>
    </header>
  )
}
