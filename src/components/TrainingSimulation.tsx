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
  const { t } = useLingui()
  const [step, setStep] = useState<Step>('ready')
  const [version, setVersion] = useState(0)
  const displayedVersion = step === 'updated' ? version - 1 : version
  const probabilities = SNAPSHOTS[displayedVersion]
  const hasPrediction = step !== 'ready'
  const showTarget = step === 'revealed' || step === 'updated' || step === 'complete'
  const candidates = [t`Paris`, t`London`, t`Rome`, t`Other tokens`]
  const concepts = [t`Capital city`, t`France`, t`Animals`, t`Colors`]
  const explanation = {
    ready: t`Predict to see which concept neurons activate for this context. The next token stays hidden.`,
    predicted: t`The “capital city” and “France” neurons activate for this context. Their connections influence the next-token probabilities. Now reveal the target to compare.`,
    revealed: t`The text continues with Paris. Giving this target a low probability means a larger prediction error.`,
    updated: t`The connections from the active neurons now favor Paris more strongly. The bars still show the previous prediction; predict again to see the effect.`,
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
            <p><Trans>The <span className="training-context-cue" data-active={hasPrediction}>capital</span> of <span className="training-context-cue" data-active={hasPrediction}>France</span> is</Trans> <span className="training-blank" aria-label={t`Hidden next token`}>…</span></p>
            <span className="training-card-note"><Trans>The model cannot see the target.</Trans></span>
          </div>
          <div className="training-connections training-connections--context" aria-hidden="true">
            <svg viewBox="0 0 100 208" preserveAspectRatio="none">
              {concepts.map((_, index) => <path key={index} d={`M 0 104 C 40 104, 60 ${26 + index * 52}, 100 ${26 + index * 52}`} data-active={hasPrediction && index < 2} strokeWidth={hasPrediction && index < 2 ? 2 : 1} vectorEffect="non-scaling-stroke" />)}
            </svg>
            <span>↓</span>
          </div>
          <div className="training-neurons" data-updated={step === 'updated'}>
            <span className="training-card-label"><Trans>Concept neurons</Trans></span>
            <ul aria-label={t`Illustrative concept neurons`}>
              {concepts.map((concept, index) => {
                const active = hasPrediction && index < 2
                return <li key={index} data-active={active}>
                  <span className="training-neuron-dot" aria-hidden="true" />
                  <span><strong>{concept}</strong><small>{!hasPrediction ? t`Awaiting prediction` : active ? t`Active` : t`Inactive`}</small></span>
                </li>
              })}
            </ul>
            <span className="training-card-note"><Trans>Training updates: {version} / 3</Trans></span>
          </div>
          <div className="training-connections training-connections--output" aria-hidden="true">
            <svg viewBox="0 0 100 208" preserveAspectRatio="none">
              {[0, 1].flatMap((neuron) => candidates.map((_, candidate) => <path
                key={`${neuron}-${candidate}`}
                d={`M 0 ${26 + neuron * 52} C 40 ${26 + neuron * 52}, 60 ${26 + candidate * 52}, 100 ${26 + candidate * 52}`}
                data-active={hasPrediction}
                data-target={showTarget && candidate === 0}
                strokeWidth={hasPrediction ? 0.6 + SNAPSHOTS[version][candidate] / 100 * 5 : 1}
                vectorEffect="non-scaling-stroke"
              />))}
            </svg>
            <span>↓</span>
          </div>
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
            <span className="training-card-note"><Trans>Thicker connections have more influence on the next prediction.</Trans></span>
          </div>
        </div>

        <p className="training-explanation" role="status" aria-atomic="true">{explanation}</p>
        <div className="training-actions">
          <button type="button" onClick={advance} disabled={step === 'complete'}>{nextLabel}<span aria-hidden="true"> →</span></button>
          <button className="training-secondary" type="button" onClick={() => { setVersion(0); setStep('ready') }}><Trans>Reset</Trans></button>
        </div>
      </div>
      <footer className="training-demo__footnote">
        <Trans>Illustrative neurons, connections, and probabilities, not a real training run. The concept labels are a simplification: real concepts can involve many neurons. These controls do not change the live model. Words stand in for tokens here.</Trans>{' '}
        <a href="https://ronreiter.github.io/llm-for-dummies/" target="_blank" rel="noreferrer"><Trans>Inspired by LLM for Dummies.</Trans></a>
      </footer>
    </section>
  )
}
