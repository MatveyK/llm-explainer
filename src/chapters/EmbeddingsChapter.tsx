import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import EmbeddingExplorer from '../components/EmbeddingExplorer'
import IdealEmbeddingExplorer from '../components/IdealEmbeddingExplorer'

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

      <IdealEmbeddingExplorer />

      <p>
        <Trans>
          Now try a real model. Its vectors have hundreds of learned dimensions,
          rather than the two features we chose above. Projecting them onto a flat
          map can distort which words appear close together. The nearest-word
          scores below compare the original vectors, not their positions on the map.
        </Trans>
      </p>

      <EmbeddingExplorer />
    </ChapterFrame>
  )
}
