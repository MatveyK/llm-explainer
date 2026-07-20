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
          also reveal its weak spots. The model is optimizing a continuation,
          not directly checking truth, intent, or consequences.
        </Trans>
      </p>
      <p>
        <Trans>
          A useful explainer should keep both sides visible: the machinery is
          genuinely powerful, and the outputs still need context, evaluation,
          and careful use.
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
