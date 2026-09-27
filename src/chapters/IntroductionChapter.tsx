import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'

export function IntroductionChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 1</Trans>}
      id="introduction"
      title={<Trans>A Machine Made of Small Steps</Trans>}
    >
      <p className="lede">
        <Trans>
          A{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            large language model (LLM)
          </mark>{' '}
          can write fluent text, but its central task is to predict the{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            next token
          </mark>{' '}
          from the context it has already received. Many mechanisms contribute
          to that prediction; the result is a set of{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            probabilities
          </mark>{' '}
          for what could come next.
        </Trans>
      </p>
      <p>
        <Trans>
          Imagine starting a text in the style of Montesquieu and asking a
          machine to continue it. The machine builds its answer one piece at a
          time. Each new piece becomes part of the context for the next
          prediction.
        </Trans>
      </p>
      <p>
        <Trans>
          We will start by exploring those predictions. From there, the lesson
          moves through training, tokenization, word embeddings, and attention,
          before bringing the pieces together in a real model. Keep one
          idea in mind throughout: all these mechanisms help the model assign
          probabilities to the next token.
        </Trans>
      </p>
    </ChapterFrame>
  )
}
