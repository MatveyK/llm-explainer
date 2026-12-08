import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { TrainingSimulation } from '../components/TrainingSimulation'
import { AuthorStyleDemo } from '../components/AuthorStyleDemo'
import { TrainingDataSources } from '../components/TrainingDataSources'

export function TrainingChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 2</Trans>}
      id="training"
      title={<Trans>Data and Training</Trans>}
    >
      <p>
        <Trans>
          Where do the <mark className="keyword-highlight keyword-highlight-blue">probabilities</mark> in the previous
          chapter come from? An LLM has many{' '}
          <mark className="keyword-highlight keyword-highlight-green">parameters</mark>, numbers that influence
          its predictions. During <mark className="keyword-highlight keyword-highlight-green">training</mark>,
          the model gradually improves its predictions by learning from text. Let’s see how.
        </Trans>
      </p>
      <TrainingDataSources />
      <TrainingSimulation />
      <AuthorStyleDemo />
    </ChapterFrame>
  )
}
