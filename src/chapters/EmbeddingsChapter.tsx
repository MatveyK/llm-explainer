import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import EmbeddingExplorer from '../components/EmbeddingExplorer'
import { CombinedDirections, TokenDirection } from '../components/EmbeddingExamples'
import { VectorExplanation } from '../components/VectorExplanation'

export function EmbeddingsChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 4</Trans>}
      id="embeddings"
      title={<Trans>Word Embeddings</Trans>}
    >
      <p>
        <Trans>
          Representing words with numbers lets us capture their meaning and even do arithmetic with them.
          How do we get from the numbers assigned to tokens to the meanings of words?
        </Trans>
      </p>

      <TokenDirection />
      <CombinedDirections />

      <VectorExplanation />

      <p>
        <Trans>
          Real models are far more complex than this example. The{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">directions</mark> they learn can have
          thousands of <mark className="keyword-highlight keyword-highlight-yellow">dimensions</mark>.
          It’s often hard to say what a single direction represents, as we did with “animals”.
          We lose much of that information when we draw a two-dimensional map.
        </Trans>
      </p>
      <p><Trans>Which animals will a real model place near “fish”? Draw the map below, then select “fish” to see its closest neighbors.</Trans></p>
      <EmbeddingExplorer />
    </ChapterFrame>
  )
}
