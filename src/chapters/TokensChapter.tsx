import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'
import { TokenizationDemo } from '../components/TokenizationDemo'
import { TokenWordExplanation } from '../components/TokenWordExplanation'

export function TokensChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 3</Trans>}
      id="tokens"
      title={<Trans>Tokens and Tokenization</Trans>}
    >
      <p>
        <Trans>
          A <mark className="keyword-highlight keyword-highlight-red">token</mark> is a piece of a word.{' '}
          <mark className="keyword-highlight keyword-highlight-red">Tokenization</mark> splits words into tokens.
          Why use tokens instead of whole words?
        </Trans>
      </p>

      <TokenWordExplanation />

      <DemoPanel
        title={<Trans>Explore tokenization</Trans>}
        caption={
          <Trans>
            See how a phrase splits into tokens and find the{' '}
            <mark className="keyword-highlight keyword-highlight-red">numeric ID</mark> for each one.
          </Trans>
        }
      >
        <TokenizationDemo />
      </DemoPanel>
    </ChapterFrame>
  )
}
