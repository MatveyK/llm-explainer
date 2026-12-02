import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import EmbeddingExplorer from '../components/EmbeddingExplorer'
import { NumberAxis, VectorAddition } from '../components/EmbeddingExamples'
import { MeaningMap } from '../components/MeaningMap'
import { VectorExplanation } from '../components/VectorExplanation'


export function EmbeddingsChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 5</Trans>}
      id="embeddings"
      title={<Trans>Word Embeddings</Trans>}
    >
      <p>
        <Trans>
          After tokenization, every token becomes a{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            vector
          </mark>
          . You can picture that vector as a{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            position
          </mark>{' '}
          in a very large meaning space, where nearby positions tend to behave
          similarly.
        </Trans>
      </p>
      <p>
        <Trans>
          The model never stores a dictionary definition for each point.
          Instead, it learns useful{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            coordinates
          </mark>{' '}
          from the{' '}
          <mark className="keyword-highlight keyword-highlight-red">
            statistical company
          </mark>{' '}
          each token keeps across training examples.
        </Trans>
      </p>

      <VectorExplanation />

      <NumberAxis />

      <MeaningMap />

      <VectorAddition />

      <p>
        <Trans>
          Now try a real embedding model. It learns many coordinates whose
          individual meanings are usually not neatly labeled. The explorer below
          computes vectors for your text and compresses them into two dimensions.
          This loses information: nearby points on the map are not always close
          in the original space, and the axes do not stand for singular, plural,
          or animal size.
        </Trans>
      </p>

      <EmbeddingExplorer />

    </ChapterFrame>
  )
}
