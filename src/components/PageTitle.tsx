import { Trans } from '@lingui/react/macro'

export function PageTitle() {
  return (
    <header className="page-title" id="top">
      <p className="publish-date">
        <Trans>A journey</Trans>
      </p>
      <h1 id="app-title">
        <Trans>How Large Language Models Work</Trans>
      </h1>
    </header>
  )
}
