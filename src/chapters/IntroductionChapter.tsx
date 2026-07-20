import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'

export function IntroductionChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Introduction</Trans>}
      id="introduction"
      title={<Trans>A Machine Made of Small Steps</Trans>}
    >
      <p className="lede">
        <Trans>
          A{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            large language model (LLM)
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
      <p>
        <Trans>
          An{' '}
          <mark className="keyword-highlight keyword-highlight-blue">LLM</mark>{' '}
          can seem complex at a first glance, but each individual component is
          not that hard. An{' '}
          <mark className="keyword-highlight keyword-highlight-blue">LLM</mark>{' '}
          is just a culmination of years of research and data accumulation.
        </Trans>
      </p>

      <p>
        <Trans>
          Imagine you have to write a text for tomorrow. Not a simple text, but a text in the style of Montesquieu.
          How would you go about that ? You can copy-paste the whole existing text, of course. But that's just blatantly copying
          an already existing work. What if you could just give a first phrase and let a machine keep going for you ?
        </Trans>
      </p>

      <p>
        TODO Add a whole segment about the n-grams and their limitations here ?
      </p>
    </ChapterFrame>
  )
}
