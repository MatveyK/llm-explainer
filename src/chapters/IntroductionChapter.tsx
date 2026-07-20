import { Trans } from '@lingui/react/macro'
import { DemoPanel } from '../components/DemoPanel'

export function IntroductionChapter() {
  return (
    <header className="article-hero" id="top">
      <p className="publish-date">
        <Trans>A journey</Trans>
      </p>
      <h1 id="app-title">
        <Trans>How Large Language Models Work</Trans>
      </h1>
      <p className="lede">
        <Trans>
          A{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            language model
          </mark>{' '}
          can look uncannily fluent from the outside. Inside, it is a layered
          machine that turns{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            text into numbers
          </mark>
          , compares those numbers, and chooses the{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            next token
          </mark>{' '}
          one step at a time.
        </Trans>
      </p>
      <p>
        <Trans>
          This page follows the rhythm of a{' '}
          <mark className="keyword-highlight keyword-highlight-red">
            longform visual essay
          </mark>
          : a narrow reading column, quiet navigation, and short demonstrations
          placed exactly where the idea needs to be touched.
        </Trans>
      </p>
      <DemoPanel
        title={<Trans>From sentence to signal</Trans>}
        caption={
          <Trans>
            Each block represents a transformation the model applies before it
            can produce a continuation.
          </Trans>
        }
      >
        <div className="pipeline-demo" aria-hidden="true">
          <span>Text</span>
          <span>Tokens</span>
          <span>Vectors</span>
          <span>Attention</span>
          <span>Next token</span>
        </div>
      </DemoPanel>
    </header>
  )
}
