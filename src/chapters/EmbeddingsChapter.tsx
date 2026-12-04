import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import EmbeddingExplorer from '../components/EmbeddingExplorer'
import { CombinedDirections, MeaningDirections, PluralDirection, TokenDirection } from '../components/EmbeddingExamples'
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
          With <mark className="keyword-highlight keyword-highlight-green">tokenization</mark>, each <mark className="keyword-highlight keyword-highlight-green">token</mark> gets a number (so each word gets one in our examples).
          But to build sentences that make sense, we need a way to give the model the meaning of each word. How can we do that?
        </Trans>
      </p>
      <p>
        <Trans>
          With <mark className="keyword-highlight keyword-highlight-blue">embeddings</mark>, we can put meaning into numbers and even do math with them!
        </Trans>
      </p>

      <TokenDirection />
      <MeaningDirections />
      <PluralDirection />
      <CombinedDirections />

      <VectorExplanation />

      <p>
        <Trans>
          Real models are way more complex than our map. Their <mark className="keyword-highlight keyword-highlight-blue">vectors</mark> can have thousands of <mark className="keyword-highlight keyword-highlight-yellow">dimensions</mark>.
          A word’s meaning is spread across several of them. That makes it hard to say what any one dimension means, as we did with “animals”.
          Some information is also lost when we draw everything on a flat map.
        </Trans>
      </p>
      <p><Trans>Which animals will a real model place near “fish”? Draw the map below, then select “fish” to see its closest neighbors.</Trans></p>
      <EmbeddingExplorer />
    </ChapterFrame>
  )
}
