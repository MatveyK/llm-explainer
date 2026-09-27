import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'

export function ConclusionChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 7</Trans>}
      id="conclusion"
      title={<Trans>How It All Fits in a Real Model</Trans>}
    >
      <p>
        <Trans>
          We began with the next-token prediction. Tokenization breaks the
          context into pieces, embeddings turn those pieces into vectors, and
          attention lets each position draw on the context available to it.
          Together with other learned transformations, these mechanisms
          produce the probabilities used to choose the next token.
        </Trans>
      </p>
      <p>
        <Trans>
          A real model combines these operations in many layers. This simplified
          decoder-only transformer shows where the ideas from the lesson fit
          during generation.
        </Trans>
      </p>

      <DemoPanel
        title={<Trans>From context to the next token</Trans>}
        caption={
          <Trans>
            Read the steps in order, then follow the loop back with the new
            token added to the context.
          </Trans>
        }
      >
        <aside className="model-training-note">
          <strong><Trans>Before generation: training</Trans></strong>
          <p>
            <Trans>
              Training adjusts the model's parameters using examples. During
              generation, the model uses those learned parameters to process
              the context; it does not retrain them for each new token.
            </Trans>
          </p>
        </aside>

        <ol className="model-pipeline" role="list">
          <li>
            <strong><Trans>Text</Trans></strong>
            <p><Trans>The prompt and tokens generated so far.</Trans></p>
          </li>
          <li>
            <strong><Trans>Tokenization</Trans></strong>
            <p><Trans>Split the text into token IDs.</Trans></p>
          </li>
          <li>
            <strong><Trans>Embeddings</Trans></strong>
            <p><Trans>Token vectors with position information.</Trans></p>
          </li>
          <li className="model-pipeline__layers">
            <strong><Trans>Transformer blocks</Trans></strong>
            <p><Trans>Attention and feed-forward transformations, repeated over many layers.</Trans></p>
          </li>
          <li>
            <strong><Trans>Probabilities</Trans></strong>
            <p><Trans>Output scores become next-token probabilities.</Trans></p>
          </li>
          <li>
            <strong><Trans>Selection</Trans></strong>
            <p><Trans>Sample a token or apply a deterministic rule.</Trans></p>
          </li>
          <li>
            <strong><Trans>Repeat</Trans></strong>
            <p><Trans>Append the token to the context and predict again.</Trans></p>
          </li>
        </ol>

        <p className="model-detail-note">
          <Trans>
            Transformer blocks also use normalization and residual connections
            to stabilize and carry information through the layers. Position
            information tells the model about token order; its exact form
            varies between architectures.
          </Trans>
        </p>
        <p className="model-loop-note">
          <span aria-hidden="true">↶</span>
          <Trans>
            Back to the context: each selected token becomes input for the next
            prediction. The loop continues until a stopping condition is met.
          </Trans>
        </p>
      </DemoPanel>

      <section className="conclusion-limits" id="limits" aria-labelledby="limits-title">
        <h3 id="limits-title"><Trans>Fluency Is Not Understanding</Trans></h3>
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
            The model's outputs still need context, evaluation, and careful use.
            These questions can help you assess a response.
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
            <li><Trans>What evidence would confirm this answer?</Trans></li>
            <li><Trans>Which part depends on hidden context?</Trans></li>
            <li><Trans>What would change if the prompt changed slightly?</Trans></li>
          </ul>
        </DemoPanel>
      </section>

      <footer className="article-footer">
        <p>
          <strong>
            <Trans>
              If you remember one thing: all these mechanisms produce
              probabilities for the next token. Fluent output does not
              guarantee truth.
            </Trans>
          </strong>
        </p>
      </footer>
    </ChapterFrame>
  )
}
