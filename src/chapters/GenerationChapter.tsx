import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { NextTokenPredictionDemo } from '../components/NextTokenPredictionDemo'

export function GenerationChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 2</Trans>}
      id="generation"
      title={<Trans>Generation Is a Chain of Choices</Trans>}
    >
      <p>
        <Trans>
          A{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            token
          </mark>
          {' '}is a piece of text: a word, part of a word, or punctuation. Given
          the text so far, the model assigns a{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            probability
          </mark>{' '}
          to each possible next token. A token is selected, added to the
          context, and the model predicts again. Repeating this loop produces
          a full answer.
        </Trans>
      </p>
      <p>
        <Trans>
          These probabilities come from parameters learned during training and
          the mechanisms that process the current context. We will explore
          those mechanisms later. For now, the key idea is that the model
          predicts a range of possible continuations, each with its own
          probability.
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
      <p>
        <Trans>
          Sampling draws a token using these probabilities, so the same prompt
          can lead to different continuations. A deterministic rule, such as
          always taking the most likely token, can give the same result again
          under the same conditions. In both cases, the model first produces
          probabilities; the selection rule decides which token to use.
        </Trans>
      </p>

      <NextTokenPredictionDemo />
    </ChapterFrame>
  )
}
