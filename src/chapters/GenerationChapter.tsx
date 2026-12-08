import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { NextTokenPredictionDemo } from '../components/NextTokenPredictionDemo'

export function GenerationChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 1</Trans>}
      id="generation"
      title={<Trans>One Word Piece at a Time</Trans>}
    >
      <p>
        <Trans>
          How would you finish the sentence “The capital of Switzerland is”? The LLM calculates the{' '}
          <mark className="keyword-highlight keyword-highlight-blue">probability</mark> of each{' '}
          <mark className="keyword-highlight keyword-highlight-red">word piece</mark>{' '}
          that could come next. It uses those probabilities to pick one and adds it to the sentence.
          Then it repeats the process to choose the next piece, and so on.
        </Trans>
      </p>

      <NextTokenPredictionDemo />
    </ChapterFrame>
  )
}
