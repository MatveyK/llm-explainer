import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { NextTokenPredictionDemo } from '../components/NextTokenPredictionDemo'

export function GenerationChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 4</Trans>}
      id="generation"
      title={<Trans>Generation Is a Chain of Choices</Trans>}
    >
      <p>
        <Trans>
          The model produces text by{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            predicting one token
          </mark>
          , adding it to the context, and then predicting again. A full answer
          is the trace left by thousands of small{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            probability decisions
          </mark>
          .
        </Trans>
      </p>
      <p>
        <Trans>
          <mark className="keyword-highlight keyword-highlight-red">
            Sampling settings
          </mark>{' '}
          change how sharply the model favors its most likely option. Lower{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            temperature
          </mark>{' '}
          is steadier. Higher temperature lets more unlikely continuations enter
          the race.
        </Trans>
      </p>

      <NextTokenPredictionDemo />
    </ChapterFrame>
  )
}
