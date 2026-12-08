import { Trans } from '@lingui/react/macro'
import { AttentionMechanismExplorer } from '../components/AttentionMechanismExplorer'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'

export function AttentionChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 5</Trans>}
      id="attention"
      title={<Trans>Attention Lets Tokens Compare Notes</Trans>}
    >
      <p>
        <Trans>
          Once tokens have positions, the{' '}
          <mark className="keyword-highlight keyword-highlight-lavender">
            transformer
          </mark>{' '}
          repeatedly asks each token which earlier tokens matter for the next
          calculation. This is the{' '}
          <mark className="keyword-highlight keyword-highlight-lavender">
            attention mechanism
          </mark>
          : a learned way to route <mark className="keyword-highlight keyword-highlight-lavender">context</mark>.
        </Trans>
      </p>
      <p>
        <Trans>
          Attention does not make the model conscious of a sentence. It gives
          every token a controlled way to <em>borrow information</em> from the rest of the{' '}
          <mark className="keyword-highlight keyword-highlight-lavender">sequence</mark>.
        </Trans>
      </p>

      <DemoPanel
        title={<Trans>Interactive attention fan</Trans>}
        caption={
          <Trans>
            See which tokens receive the most attention.
          </Trans>
        }
      >
        <AttentionMechanismExplorer />
      </DemoPanel>
    </ChapterFrame>
  )
}
