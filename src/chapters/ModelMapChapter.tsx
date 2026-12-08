import { Trans, useLingui } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { WordDirectionRecap } from '../components/EmbeddingExamples'
import type { AppLocale } from '../i18n'
import './ModelMapChapter.css'

// A small illustrative vocabulary. Leading spaces belong to the token.
const promptTokens: Record<AppLocale, ReadonlyArray<readonly [string, number]>> = {
  en: [['The', 12], [' capital', 54], [' of', 7], [' Switz', 83], ['erland', 26], [' is', 9]],
  fr: [['La', 14], [' capitale', 57], [' de', 5], [' la', 11], [' Sui', 81], ['sse', 28], [' est', 8]],
}

export function ModelMapChapter({ locale }: { locale: AppLocale }) {
  const { t } = useLingui()
  const tokens = promptTokens[locale]
  const prompt = tokens.map(([piece]) => piece).join('')
  const selected = t`Bern`
  const candidates = [
    { label: selected, probability: 0.85 },
    { label: t`Zurich`, probability: 0.05 },
    { label: t`Other tokens`, probability: 0.10 },
  ]
  const percentages = new Intl.NumberFormat(locale, { style: 'percent' })

  return (
    <ChapterFrame id="model-map" title={<Trans>Inside the model</Trans>}>
      <figure className="model-map">
        <figcaption><Trans>
          Follow the <mark className="keyword-highlight keyword-highlight-blue">prompt</mark> from chapter 1 through one
          prediction. The token splits, numbers and probabilities are illustrative.
        </Trans></figcaption>
        <div className="map-flow">
          <div className="map-endpoint">
            <strong><Trans>Prompt</Trans></strong> {prompt}
          </div>

          <section className="map-stage map-tokenization">
            <h3><a href="#tokens"><Trans>Chapter 3 · Tokenization</Trans></a></h3>
            <p><Trans>
              The <mark className="keyword-highlight keyword-highlight-red">tokenizer</mark> splits the prompt into pieces
              and gives each piece an <mark className="keyword-highlight keyword-highlight-red">ID</mark>.
            </Trans></p>
            <ul className="map-tokens" role="list">
              {tokens.map(([piece, id]) => (
                <li key={id}><b>{piece}</b><small>ID {id}</small></li>
              ))}
            </ul>
          </section>

          <div className="map-operations">
            <section className="map-stage map-embeddings">
              <h3><a href="#embeddings"><Trans>Chapter 4</Trans> · <Trans>Word Embeddings</Trans></a></h3>
              <WordDirectionRecap token={tokens[1]} />
            </section>

            <section className="map-stage map-layers">
              <h3><Trans>Repeated <mark className="keyword-highlight keyword-highlight-lavender">transformer layers</mark></Trans></h3>
              <p><Trans>
                Each <mark className="keyword-highlight keyword-highlight-lavender">layer</mark> updates the{' '}
                <mark className="keyword-highlight keyword-highlight-yellow">vectors</mark> using the{' '}
                <mark className="keyword-highlight keyword-highlight-lavender">context</mark> so far.
              </Trans></p>
            </section>

            <section className="map-stage map-prediction">
              <h3><a href="#generation"><Trans>
                Chapter 1 · <mark className="keyword-highlight keyword-highlight-blue">Next-token prediction</mark>
              </Trans></a></h3>
              <p><Trans>
                The <mark className="keyword-highlight keyword-highlight-green">output weights</mark> turn the last vector
                into a score for each possible next token. The scores become{' '}
                <mark className="keyword-highlight keyword-highlight-blue">probabilities</mark>.
              </Trans></p>
              <ul className="map-probabilities" role="list" aria-label={t`Illustrative probabilities`}>
                {candidates.map(({ label, probability }) => (
                  <li key={label}>
                    <span>{label}</span>
                    <span aria-hidden="true" className="map-track"><i style={{ width: `${probability * 100}%` }} /></span>
                    <b>{percentages.format(probability)}</b>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="map-endpoint map-next">
            {prompt} <mark>{selected}</mark>
            <strong><Trans>The model starts again with this phrase to predict the next token.</Trans></strong>
          </div>

          <aside className="map-training">
            <h3><a href="#training"><Trans>Chapter 2 · Training</Trans></a></h3>
            <p><Trans>
              Before this prompt arrived, <mark className="keyword-highlight keyword-highlight-green">training</mark> on
              examples adjusted the <mark className="keyword-highlight keyword-highlight-yellow">embedding table</mark>, the{' '}
              <mark className="keyword-highlight keyword-highlight-lavender">layers</mark> and the{' '}
              <mark className="keyword-highlight keyword-highlight-green">output weights</mark>. Those numbers stay fixed
              during <mark className="keyword-highlight keyword-highlight-blue">generation</mark>.
            </Trans></p>
          </aside>
        </div>
      </figure>
    </ChapterFrame>
  )
}
