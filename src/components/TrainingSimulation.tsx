import { useEffect, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './TrainingDemos.css'

const SNAPSHOTS = [
  [10, 40, 30, 20],
  [35, 30, 20, 15],
  [65, 15, 10, 10],
  [85, 5, 5, 5],
] as const

const PLAYBACK = [
  { phase: 'predict', duration: 700 },
  { phase: 'to-compare', duration: 250 },
  { phase: 'compare', duration: 850 },
  { phase: 'to-adjust', duration: 250 },
  { phase: 'adjust', duration: 850 },
  { phase: 'return', duration: 600 },
] as const

export function TrainingSimulation() {
  const { t } = useLingui()
  const [round, setRound] = useState(0)
  const [frame, setFrame] = useState<number | null>(null)
  const phase = frame === null ? null : PLAYBACK[frame].phase
  const totalRounds = SNAPSHOTS.length - 1
  const complete = round === totalRounds
  const probabilities = SNAPSHOTS[round]
  const previousProbability = SNAPSHOTS[Math.max(0, round - 1)][0]
  const parisProbability = probabilities[0]
  const otherProbability = 100 - parisProbability
  const candidates = [t`Paris`, t`London`, t`Rome`, t`Other tokens`]

  const steps = [
    { phase: 'predict', label: t`Predict the next word`, arrow: 'to-compare' },
    { phase: 'compare', label: t`Compare with the training data`, arrow: 'to-adjust' },
    { phase: 'adjust', label: t`Adjust the model parameters`, arrow: null },
  ]

  useEffect(() => {
    if (frame === null) return

    const timer = window.setTimeout(() => {
      const nextFrame = frame + 1
      if (PLAYBACK[nextFrame]?.phase === 'return') {
        setRound(value => value + 1)
      }
      setFrame(nextFrame < PLAYBACK.length ? nextFrame : null)
    }, PLAYBACK[frame].duration)
    return () => window.clearTimeout(timer)
  }, [frame])

  function trainOneRound() {
    if (complete || frame !== null) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRound(value => Math.min(value + 1, totalRounds))
    } else {
      setFrame(0)
    }
  }

  function reset() {
    setFrame(null)
    setRound(0)
  }

  return (
    <section className="training-demo" aria-labelledby="training-simulation-title">
      <header className="training-demo__header">
        <span className="training-demo__eyebrow"><Trans>Learn from the next token</Trans></span>
        <h3 id="training-simulation-title"><Trans>Real data dictates the probabilities</Trans></h3>
        <p><Trans>Train on the same example again and watch the probability of Paris grow.</Trans></p>
      </header>

      <div className="training-simulation">
        <section className="training-panel training-example">
          <h4><span className="training-panel-number">1</span> <Trans>Training data</Trans></h4>
          <p className="training-phrase"><Trans>The capital of France is <mark className="training-target">Paris</mark></Trans></p>
          <p className="training-card-note"><Trans>Paris is the next word in the training text. Each round uses this same answer.</Trans></p>
        </section>

        <section className="training-panel">
          <h4><span className="training-panel-number">2</span> <Trans>Train the model</Trans></h4>
          <div className="training-probabilities">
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
                  ? <Trans>After three rounds, Paris is much more likely to complete the phrase. Its probability is now the highest it reaches in this demo. Real training repeats this process across many different texts.</Trans>
                  : <Trans>The parameters have been adjusted to make Paris more likely. Repeat with the same example to increase its probability again.</Trans>}
            </p>
            {complete && (
              <p className="training-explanation training-callout">
                <Trans><strong>Paris finishes at {parisProbability}%, short of 100%.</strong> When the model samples from these probabilities, there’s a {otherProbability}% chance it picks a different word, such as London. This is one way an LLM can give a wrong answer.</Trans>
              </p>
            )}
          </div>

          <div className="training-loop">
            <ol className="training-steps" aria-label={t`Each training round`}>
              {steps.map(step => (
                <li key={step.phase} aria-current={phase === step.phase ? 'step' : undefined}>
                  <span className="training-step-label">{step.label}</span>
                  {step.arrow && <span className="training-arrow" aria-hidden="true" data-active={phase === step.arrow}>→</span>}
                </li>
              ))}
            </ol>
            <div className="training-loop-return" aria-hidden="true" data-active={phase === 'return'} />
          </div>
          <div className="training-actions">
            <button type="button" onClick={trainOneRound} disabled={complete || frame !== null}>
              {complete ? <Trans>Training complete</Trans> : <Trans>Train one round</Trans>}
            </button>
            <button className="training-secondary" type="button" onClick={reset}><Trans>Reset</Trans></button>
          </div>
        </section>
      </div>
      <footer className="training-demo__footnote">
        <Trans>Illustrative probabilities, not a real training run.</Trans>{' '}
        <a href="https://ronreiter.github.io/llm-for-dummies/" target="_blank" rel="noreferrer"><Trans>Inspired by LLM for Dummies.</Trans></a>
      </footer>
    </section>
  )
}
