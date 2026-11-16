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
      title={<Trans>Tokens Are the Model's Alphabet</Trans>}
    >
      <p>
        <Trans>
          A model does not receive a paragraph as one complete thought. The
          text is split into{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            tokens
          </mark>
          : common words,{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            word fragments
          </mark>
          , punctuation, and sometimes stray spaces that carry meaning of their
          own.
        </Trans>
      </p>
      <p>
        <Trans>
          <mark className="keyword-highlight keyword-highlight-green">
            Tokenization
          </mark>{' '}
          is the first compromise. It lets a{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            finite vocabulary
          </mark>{' '}
          cover almost any text, but it also means the model sees language
          through pieces that do not always match how humans divide words.
        </Trans>
      </p>

      <TokenWordExplanation />

      <DemoPanel
        title={<Trans>Explore tokenization</Trans>}
        caption={
          <Trans>
            A phrase, split into tokens and their numeric IDs.
          </Trans>
        }
      >
        <TokenizationDemo />
      </DemoPanel>
    </ChapterFrame>
  )
}
