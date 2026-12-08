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
  const nextRound = round + 1
  const bernProbability = probabilities[0]
  const otherProbability = 100 - bernProbability
  const candidates = [t`Bern`, t`Zurich`, t`Geneva`, t`Other tokens`]

  const steps = [
    { phase: 'predict', label: t`Predict the next word`, arrow: 'to-compare' },
    { phase: 'compare', label: t`Compare with the training data`, arrow: 'to-adjust' },
    { phase: 'adjust', label: t`Adjust the model parameters`, arrow: null },
  ]

  useEffect(() => {
    if (frame === null) return

    const timer = window.setTimeout(() => {
      const nextFrame = frame + 1
      if (nextFrame < PLAYBACK.length) {
        setFrame(nextFrame)
      } else {
        setRound(value => value + 1)
        setFrame(null)
      }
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
        <h3 id="training-simulation-title"><Trans>How is the model trained?</Trans></h3>
        <p><Trans>Consider this sentence.</Trans></p>
        <p className="training-phrase"><Trans>The capital of Switzerland is <mark className="training-target">Bern</mark>.</Trans></p>
      </header>

      <div className="training-process">
        <div className="training-simulation">
          <div className="training-loop">
            <ol className="training-steps" aria-label={t`Each training round`}>
              {steps.map((step, index) => (
                <li key={step.phase} aria-current={phase === step.phase ? 'step' : undefined}>
                  <span className="training-step-label">{index + 1}.&nbsp;{step.label}</span>
                  {step.arrow && <span className="training-arrow" aria-hidden="true" data-active={phase === step.arrow}>→</span>}
                </li>
              ))}
            </ol>
            <div className="training-loop-return" aria-hidden="true" data-active={phase === 'return'} />
          </div>

          <ul className="training-probabilities" aria-label={t`Illustrative probabilities`}>
            {candidates.map((candidate, index) => (
              <li key={index} data-target={index === 0}>
                <span>{candidate}</span>
                <strong>{probabilities[index]}%</strong>
                <span className="training-bar" aria-hidden="true"><i style={{ width: `${probabilities[index]}%` }} /></span>
              </li>
            ))}
          </ul>

          <div className="training-progress" role="status" aria-atomic="true">
            <p className="training-improvement">
              {round === 0
                ? <Trans>Bern starts at {bernProbability}%</Trans>
                : <Trans>Bern rises from {previousProbability}% to {bernProbability}%</Trans>}
            </p>
            <div className="training-feedback">
              <p className="training-explanation" aria-hidden={complete}>
                {round === 0
                  ? <Trans>Before training, the model gives Zurich the highest chance of coming next.</Trans>
                  : <Trans>Training on the sentence “The capital of Switzerland is Bern.” made the model more likely to predict Bern.</Trans>}
              </p>
              {complete && (
                <div className="training-callout-reveal">
                  <div>
                    <p className="training-explanation training-callout">
                      <Trans>
                        <strong>Training is complete. After three rounds, the{' '}
                        <mark className="keyword-highlight keyword-highlight-blue">probability</mark> of choosing Bern
                        reaches {bernProbability}%. Even though this probability is high, it’s still below 100%.</strong>{' '}
                        That leaves a {otherProbability}% chance of choosing another answer, such as Zurich or Geneva.
                      </Trans>
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="training-actions">
            <button type="button" onClick={trainOneRound} disabled={complete || frame !== null}>
              {complete
                ? <Trans>Training complete</Trans>
                : frame !== null
                  ? <Trans>Training round {nextRound}…</Trans>
                  : <Trans>Start round {nextRound}</Trans>}
            </button>
            <button className="training-secondary" type="button" onClick={reset}><Trans>Reset</Trans></button>
          </div>
        </div>
        <footer className="training-demo__footnote">
          <Trans>Illustrative probabilities, not a real training run.</Trans>{' '}
          <a href="https://ronreiter.github.io/llm-for-dummies/" target="_blank" rel="noreferrer"><Trans>Inspired by LLM for Dummies.</Trans></a>
        </footer>
      </div>
    </section>
  )
}
