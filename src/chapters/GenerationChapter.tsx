import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { NextTokenPredictionDemo } from '../components/NextTokenPredictionDemo'

export function GenerationChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 1</Trans>}
      id="generation"
      title={<Trans>How an Answer Takes Shape Step by Step</Trans>}
    >
      <p>
        <Trans>
          How would you finish “The capital of Switzerland is”? You may already have thought of “Bern”.
          The model works with pieces of text called <mark className="keyword-highlight keyword-highlight-green">tokens</mark>.
          A token can be a word, part of a word, or a punctuation mark. On the wheel, “·Bern” is one token in English.
          In French, “·Ber” and “ne” make “Berne”. The dot marks a space.
        </Trans>
      </p>
      <p>
        <Trans>
          At each step, the model uses the <mark className="keyword-highlight keyword-highlight-red">context</mark>.
          That’s all the text it has so far, including the facts about Switzerland and the start of your sentence.
          It gives each possible next token a <mark className="keyword-highlight keyword-highlight-blue">probability</mark>.
          As soon as you choose a token, it becomes part of the context and the model calculates the probabilities
          for the next token. Later, we’ll see how it calculates them using what it learned during training.
        </Trans>
      </p>
      <p>
        <Trans>
          The <mark className="keyword-highlight keyword-highlight-yellow">temperature</mark> changes how the
          probabilities are spread out. At a low temperature, the most likely token pulls further ahead.
          At a high temperature, the gaps narrow and less likely tokens have a better chance of being drawn.
        </Trans>
      </p>
      <p>
        <Trans>
          How do we choose the next token? On the wheel, <mark className="keyword-highlight keyword-highlight-green">you choose</mark>.
          A computer can also <mark className="keyword-highlight keyword-highlight-blue">draw a token at random</mark>,
          giving more likely tokens a better chance of being drawn. The same starting phrase can then lead to different texts.
          Another rule is to <mark className="keyword-highlight keyword-highlight-red">always choose the most likely token</mark>.
          Under the same conditions, this gives the same continuation each time.
        </Trans>
      </p>

      <NextTokenPredictionDemo />
    </ChapterFrame>
  )
}
