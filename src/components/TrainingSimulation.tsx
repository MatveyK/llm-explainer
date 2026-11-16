import { useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './TrainingDemos.css'

const SNAPSHOTS = [
  [10, 40, 30, 20],
  [35, 30, 20, 15],
  [65, 15, 10, 10],
  [85, 5, 5, 5],
] as const

export function TrainingSimulation() {
  const { t } = useLingui()
  const [round, setRound] = useState(0)
  const totalRounds = SNAPSHOTS.length - 1
  const complete = round === totalRounds
  const probabilities = SNAPSHOTS[round]
  const previousProbability = SNAPSHOTS[Math.max(0, round - 1)][0]
  const parisProbability = probabilities[0]
  const candidates = [t`Paris`, t`London`, t`Rome`, t`Other tokens`]

  return (
    <section className="training-demo" aria-labelledby="training-simulation-title">
      <header className="training-demo__header">
        <span className="training-demo__eyebrow"><Trans>Learn from the next token</Trans></span>
        <h3 id="training-simulation-title"><Trans>Real data dictates the probabilities</Trans></h3>
        <p><Trans>Train on the same example again and watch the probability of Paris grow.</Trans></p>
      </header>

      <div className="training-simulation">
        <div className="training-flow">
          <div className="training-example">
            <span className="training-card-label"><Trans>Training data</Trans></span>
            <p className="training-phrase"><Trans>Capital of France is <mark className="training-target">Paris</mark></Trans></p>
            <p className="training-card-note"><Trans>The text gives us the correct next word: Paris. Each round compares the model’s prediction with this answer and adjusts its parameters.</Trans></p>
          </div>
          <div className="training-probabilities">
            <span className="training-card-label"><Trans>The model predicts the next word</Trans></span>
            <p className="training-phrase"><Trans>The capital of France is</Trans> <span className="training-blank" aria-label={t`Next word to predict`}>…</span></p>
            <p className="training-card-note"><Trans>Paris is held back from the model’s input and used to check its prediction.</Trans></p>
            <ul aria-label={t`Illustrative probabilities`}>
              {candidates.map((candidate, index) => (
                <li key={index} data-target={index === 0}>
                  <span>{candidate}</span>
                  <strong>{probabilities[index]}%</strong>
                  <span className="training-bar" aria-hidden="true"><i style={{ width: `${probabilities[index]}%` }} /></span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="training-loop">
          <ol className="training-steps" aria-label={t`Each training round`}>
            {[t`Predict`, t`Compare with real data`, t`Adjust parameters`, t`Repeat`].map((label, index) => (
              <li key={index}><span>{index + 1}</span>{label}</li>
            ))}
          </ol>
          <div className="training-loop-return">
            <span><Trans>Same example, better prediction</Trans></span>
          </div>
        </div>

        <div className="training-progress" role="status" aria-atomic="true">
          <span className="training-card-label"><Trans>Completed rounds: {round} / {totalRounds}</Trans></span>
          <p className="training-improvement">
            {round === 0
              ? <Trans>Paris starts at {parisProbability}%</Trans>
              : <Trans>Paris: {previousProbability}% → {parisProbability}%</Trans>}
          </p>
          <p className="training-explanation">
            {round === 0
              ? <Trans>The model gives Paris a low probability. Train one round to compare its prediction with the text and adjust its parameters.</Trans>
              : complete
                ? <Trans>After three rounds, Paris is much more likely to complete the phrase. Real training repeats this process across many different texts.</Trans>
                : <Trans>The parameters have been adjusted to make Paris more likely. Repeat with the same example to increase its probability again.</Trans>}
          </p>
        </div>
        <div className="training-actions">
          <button type="button" onClick={() => setRound((value) => Math.min(value + 1, totalRounds))} disabled={complete}>
            {complete ? <Trans>Training complete</Trans> : <Trans>Train one round</Trans>}
            <span aria-hidden="true"> ↻</span>
          </button>
          <button className="training-secondary" type="button" onClick={() => setRound(0)}><Trans>Reset</Trans></button>
        </div>
      </div>
      <footer className="training-demo__footnote">
        <Trans>Illustrative probabilities, not a real training run.</Trans>{' '}
        <a href="https://ronreiter.github.io/llm-for-dummies/" target="_blank" rel="noreferrer"><Trans>Inspired by LLM for Dummies.</Trans></a>
      </footer>
    </section>
  )
}
