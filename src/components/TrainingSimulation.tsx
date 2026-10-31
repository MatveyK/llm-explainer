import { useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './TrainingDemos.css'

const SNAPSHOTS = [
  [10, 40, 30, 20],
  [35, 30, 20, 15],
  [65, 15, 10, 10],
  [85, 5, 5, 5],
] as const
type Step = 'ready' | 'predicted' | 'revealed' | 'updated' | 'complete'

export function TrainingSimulation() {
  const { t, i18n } = useLingui()
  const [step, setStep] = useState<Step>('ready')
  const [version, setVersion] = useState(0)
  const displayedVersion = step === 'updated' ? version - 1 : version
  const probabilities = SNAPSHOTS[displayedVersion]
  const hasPrediction = step !== 'ready'
  const showTarget = step === 'revealed' || step === 'updated' || step === 'complete'
  const candidates = [t`Paris`, t`London`, t`Rome`, t`Other tokens`]
  const parameterVersion = version + 1
  const loss = new Intl.NumberFormat(i18n.locale, { maximumFractionDigits: 2, minimumFractionDigits: 2 })
    .format(-Math.log(probabilities[0] / 100))
  const explanation = {
    ready: t`Start with a model that has not learned this example yet. The next token is hidden from its context.`,
    predicted: t`The model gives each continuation a probability. Now compare its prediction with the next token in the training text.`,
    revealed: t`The text continues with Paris. Giving this target a low probability means a larger prediction error.`,
    updated: t`The parameters have changed. The bars still show the previous prediction; run the same context through the model again.`,
    complete: t`After three illustrative updates, Paris is more likely and the prediction error is smaller. Real training repeats this process across many different texts.`,
  }[step]
  const nextLabel = {
    ready: t`Predict`,
    predicted: t`Reveal the target`,
    revealed: t`Adjust parameters`,
    updated: t`Predict again`,
    complete: t`Walkthrough complete`,
  }[step]

  function advance() {
    if (step === 'ready') setStep('predicted')
    else if (step === 'predicted') setStep('revealed')
    else if (step === 'revealed') {
      setVersion((value) => value + 1)
      setStep('updated')
    } else if (step === 'updated') {
      setStep(version === SNAPSHOTS.length - 1 ? 'complete' : 'predicted')
    }
  }

  return (
    <section className="training-demo" aria-labelledby="training-simulation-title">
      <header className="training-demo__header">
        <span className="training-demo__eyebrow"><Trans>Learn from the next token</Trans></span>
        <h3 id="training-simulation-title"><Trans>A prediction, then a correction</Trans></h3>
        <p><Trans>Follow one training example through the loop, one step at a time.</Trans></p>
      </header>

      <div className="training-simulation">
        <ol className="training-steps" aria-label={t`Training steps`}>
          {[t`Predict`, t`Compare`, t`Adjust`, t`Repeat`].map((label, index) => {
            const active = index === ({ ready: 0, predicted: 1, revealed: 2, updated: 3, complete: 3 }[step])
            return <li key={index} aria-current={active ? 'step' : undefined}><span>{index + 1}</span>{label}</li>
          })}
        </ol>

        <div className="training-flow">
          <div className="training-context">
            <span className="training-card-label"><Trans>Context</Trans></span>
            <p><Trans>The capital of France is</Trans> <span className="training-blank" aria-label={t`Hidden next token`}>…</span></p>
            <span className="training-card-note"><Trans>The model cannot see the target.</Trans></span>
          </div>
          <span className="training-arrow" aria-hidden="true">→</span>
          <div className="training-parameters" data-updated={step === 'updated'}>
            <span className="training-card-label"><Trans>Model parameters</Trans></span>
            <div className="training-parameter-grid" aria-hidden="true">
              {Array.from({ length: 12 }, (_, index) => <i key={index} style={{ opacity: 0.25 + ((index * 3 + version * 2) % 8) / 11 }} />)}
            </div>
            <span className="training-card-note"><Trans>Parameter set {parameterVersion}</Trans></span>
          </div>
          <span className="training-arrow" aria-hidden="true">→</span>
          <div className="training-probabilities">
            <span className="training-card-label"><Trans>Next-token probabilities</Trans></span>
            <ul aria-label={t`Illustrative probabilities`}>
              {candidates.map((candidate, index) => (
                <li key={index} data-target={showTarget && index === 0}>
                  <span>{candidate}</span>
                  <strong>{hasPrediction ? `${probabilities[index]}%` : '—'}</strong>
                  <span className="training-bar" aria-hidden="true"><i style={{ width: hasPrediction ? `${probabilities[index]}%` : '0%' }} /></span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="training-feedback" data-visible={showTarget}>
          <span className="training-feedback-arrow" aria-hidden="true">↶</span>
          <div>
            <span className="training-card-label"><Trans>Compare with the training text</Trans></span>
            <p>{showTarget ? <Trans>Actual next token: <strong>Paris</strong></Trans> : <Trans>The target will be revealed after the prediction.</Trans>}</p>
          </div>
          {showTarget && <div className="training-loss"><span><Trans>Prediction error (loss)</Trans></span><strong>{loss}</strong></div>}
        </div>
        <p className="training-explanation" role="status" aria-atomic="true">{explanation}</p>
        <div className="training-actions">
          <button type="button" onClick={advance} disabled={step === 'complete'}>{nextLabel}<span aria-hidden="true"> →</span></button>
          <button className="training-secondary" type="button" onClick={() => { setVersion(0); setStep('ready') }}><Trans>Reset</Trans></button>
        </div>
      </div>
      <footer className="training-demo__footnote">
        <Trans>Illustrative probabilities and parameters, not a real training run. These controls do not change the live model. Words stand in for tokens in this simplified example.</Trans>{' '}
        <a href="https://ronreiter.github.io/llm-for-dummies/" target="_blank" rel="noreferrer"><Trans>Inspired by LLM for Dummies.</Trans></a>
      </footer>
    </section>
  )
}
