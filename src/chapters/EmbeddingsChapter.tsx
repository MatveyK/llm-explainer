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
      <p><Trans>Each token now has a number. How can the model use it to learn something about what a word means?</Trans></p>

      <TokenDirection />
      <MeaningDirections />
      <PluralDirection />
      <CombinedDirections />

      <VectorExplanation />

      <p><Trans>Which animals will a real model place near “fish”? Draw the map below, then select “fish” to see its closest neighbors.</Trans></p>
      <p><Trans>We placed the words by hand in the examples above. A real model learns many clues at once. Fitting them onto a flat map loses some detail, so two words drawn close together can be farther apart in the model.</Trans></p>
      <EmbeddingExplorer />
    </ChapterFrame>
  )
}
