import { useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'

const continuations = [
  { label: 'tokens', low: 78, high: 42 },
  { label: 'patterns', low: 15, high: 28 },
  { label: 'stories', low: 5, high: 18 },
  { label: 'surprises', low: 2, high: 12 },
]

export function GenerationChapter() {
  const [temperature, setTemperature] = useState(35)

  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 4</Trans>}
      id="generation"
      title={<Trans>Generation Is a Chain of Choices</Trans>}
    >
      <p>
        <Trans>
          The model produces text by{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            predicting one token
          </mark>
          , adding it to the context, and then predicting again. A full answer
          is the trace left by thousands of small{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            probability decisions
          </mark>
          .
        </Trans>
      </p>
      <p>
        <Trans>
          <mark className="keyword-highlight keyword-highlight-red">
            Sampling settings
          </mark>{' '}
          change how sharply the model favors its most likely option. Lower{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            temperature
          </mark>{' '}
          is steadier. Higher temperature lets more unlikely continuations enter
          the race.
        </Trans>
      </p>

      <DemoPanel
        title={<Trans>Next-token sampler</Trans>}
        caption={
          <Trans>
            Raise the temperature to flatten the distribution and give the
            quieter options more room.
          </Trans>
        }
      >
        <div className="generation-demo">
          <p className="prompt-line">
            <Trans>The model predicts the next</Trans>
          </p>
          <div className="probability-list">
            {continuations.map((continuation) => {
              const blended =
                continuation.low +
                ((continuation.high - continuation.low) * temperature) / 100

              return (
                <div className="probability-row" key={continuation.label}>
                  <span>{continuation.label}</span>
                  <div className="probability-track">
                    <span style={{ width: `${blended}%` }} />
                  </div>
                  <strong>{Math.round(blended)}%</strong>
                </div>
              )
            })}
          </div>
          <label className="demo-control">
            <span>
              <Trans>Temperature</Trans>
            </span>
            <input
              max="100"
              min="0"
              onChange={(event) =>
                setTemperature(Number(event.currentTarget.value))
              }
              type="range"
              value={temperature}
            />
          </label>
        </div>
      </DemoPanel>
    </ChapterFrame>
  )
}
