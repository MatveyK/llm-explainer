import { Trans } from '@lingui/react/macro'

export function IntroductionChapter() {
  return (
    <p className="lede" id="introduction" tabIndex={-1}>
      <Trans>
        An <mark className="keyword-highlight keyword-highlight-blue">LLM</mark> is a{' '}
        <mark className="keyword-highlight keyword-highlight-blue">large language model</mark> that can
        generate high-quality text. Discover how it does this, step by step.
      </Trans>
    </p>
  )
}
