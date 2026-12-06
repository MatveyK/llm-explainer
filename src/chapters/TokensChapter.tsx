import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'
import { TokenizationDemo } from '../components/TokenizationDemo'
import { TokenWordExplanation } from '../components/TokenWordExplanation'

export function TokensChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 4</Trans>}
      id="tokens"
      title={<Trans>From Text to Numbers</Trans>}
    >
      <p>
        <Trans>
          Before the model can read a paragraph, the text is split into{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            tokens
          </mark>
          . A token can be a common word, a{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            word fragment
          </mark>
          , a punctuation mark, or even a single space.
        </Trans>
      </p>
      <p>
        <Trans>
          With{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            tokenization
          </mark>
          , the model can represent almost any text using a{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            finite vocabulary
          </mark>{' '}
          of tokens. A word we read as a whole can span several tokens.
        </Trans>
      </p>

      <TokenWordExplanation />

      <DemoPanel
        title={<Trans>Explore tokenization</Trans>}
        caption={
          <Trans>
            See how a phrase splits into tokens and find the numeric ID for each one.
          </Trans>
        }
      >
        <TokenizationDemo />
      </DemoPanel>
    </ChapterFrame>
  )
}
