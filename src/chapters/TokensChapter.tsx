import { useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'

const tokenParts = ['Language', ' models', ' do', ' not', ' read', ' words.']

export function TokensChapter() {
  const [visibleTokens, setVisibleTokens] = useState(3)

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

      <DemoPanel
        title={<Trans>Token reveal</Trans>}
        caption={
          <Trans>
            Move the slider to reveal how a sentence becomes a sequence of
            reusable pieces.
          </Trans>
        }
      >
        <div className="token-demo">
          <div className="token-row" aria-label="Tokenized sentence">
            {tokenParts.slice(0, visibleTokens).map((token) => (
              <span className="token-chip" key={token}>
                {token}
              </span>
            ))}
          </div>
          <label className="demo-control">
            <span>
              <Trans>Visible tokens</Trans>
            </span>
            <input
              max={tokenParts.length}
              min="1"
              onChange={(event) =>
                setVisibleTokens(Number(event.currentTarget.value))
              }
              type="range"
              value={visibleTokens}
            />
          </label>
        </div>
      </DemoPanel>
    </ChapterFrame>
  )
}
