import { useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { AttentionMechanismExplorer } from '../components/AttentionMechanismExplorer'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'

const attentionTargets = [
  { token: 'The', weights: [32, 8, 14, 18] },
  { token: 'model', weights: [16, 88, 24, 48] },
  { token: 'answers', weights: [10, 42, 92, 52] },
  { token: 'carefully', weights: [8, 28, 50, 96] },
]

export function AttentionChapter() {
  const [queryIndex, setQueryIndex] = useState(2)
  const active = attentionTargets[queryIndex]

  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 3</Trans>}
      id="attention"
      title={<Trans>Attention Lets Tokens Compare Notes</Trans>}
    >
      <p>
        <Trans>
          Once tokens have positions, the{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            transformer
          </mark>{' '}
          repeatedly asks each token which earlier tokens matter for the next
          calculation. This is the{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            attention mechanism
          </mark>
          : a learned way to route context.
        </Trans>
      </p>
      <p>
        <Trans>
          Attention does not make the model conscious of a sentence. It gives
          every token a controlled way to{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            borrow information
          </mark>{' '}
          from the rest of the{' '}
          <mark className="keyword-highlight keyword-highlight-red">
            sequence
          </mark>
          .
        </Trans>
      </p>

      <DemoPanel
        title={<Trans>Attention weights</Trans>}
        caption={
          <Trans>
            Pick the querying token. Taller bars show which tokens it reads
            from most strongly.
          </Trans>
        }
      >
        <div className="attention-demo">
          <div className="attention-tabs" role="tablist" aria-label="Query token">
            {attentionTargets.map((target, index) => (
              <button
                aria-selected={index === queryIndex}
                key={target.token}
                onClick={() => setQueryIndex(index)}
                role="tab"
                type="button"
              >
                {target.token}
              </button>
            ))}
          </div>
          <div className="attention-bars" aria-label="Attention distribution">
            {attentionTargets.map((target, index) => (
              <div className="attention-bar" key={target.token}>
                <span
                  style={{ height: `${active.weights[index]}%` }}
                  title={`${target.token}: ${active.weights[index]}%`}
                />
                <small>{target.token}</small>
              </div>
            ))}
          </div>
        </div>
      </DemoPanel>

      <DemoPanel
        title={<Trans>Interactive attention fan</Trans>}
        caption={
          <Trans>
            Write any text, choose an attention head, and inspect which earlier
            tokens the selected query token can read.
          </Trans>
        }
      >
        <AttentionMechanismExplorer />
      </DemoPanel>
    </ChapterFrame>
  )
}
