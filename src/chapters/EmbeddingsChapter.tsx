import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import EmbeddingExplorer from '../components/EmbeddingExplorer'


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

      <EmbeddingExplorer />

    </ChapterFrame>
  )
}
