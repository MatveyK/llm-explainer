import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'

export function LimitsChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 5</Trans>}
      id="limits"
      title={<Trans>Fluency Is Not Understanding</Trans>}
    >
      <p>
        <Trans>
          These mechanisms explain why a model can sound coherent, but they
          also reveal its weak spots. The model is optimizing a{' '}
          <mark className="keyword-highlight keyword-highlight-green">
            continuation
          </mark>
          , not directly checking{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            truth
          </mark>
          , intent, or consequences.
        </Trans>
      </p>
      <p>
        <Trans>
          A useful explainer should keep both sides visible: the machinery is
          genuinely powerful, and the outputs still need{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            context
          </mark>
          ,{' '}
          <mark className="keyword-highlight keyword-highlight-red">
            evaluation
          </mark>
          , and careful use.
        </Trans>
      </p>

      <DemoPanel
        title={<Trans>Reading checklist</Trans>}
        caption={
          <Trans>
            A compact set of questions to keep beside any model response.
          </Trans>
        }
      >
        <ul className="checklist-demo">
          <li>
            <Trans>What evidence would confirm this answer?</Trans>
          </li>
          <li>
            <Trans>Which part depends on hidden context?</Trans>
          </li>
          <li>
            <Trans>What would change if the prompt changed slightly?</Trans>
          </li>
        </ul>
      </DemoPanel>

      <footer className="article-footer">
        <p>
          <Trans>
            The structure is ready for deeper chapters, richer simulations, and
            model-backed examples as the explainer grows.
          </Trans>
        </p>
      </footer>
    </ChapterFrame>
  )
}
