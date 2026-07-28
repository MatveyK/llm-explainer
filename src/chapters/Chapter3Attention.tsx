import { Trans } from '@lingui/react/macro'
import { AttentionMechanismExplorer } from '../components/AttentionMechanismExplorer'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'

export function AttentionChapter() {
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
