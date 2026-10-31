import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { PredictionWheel } from './PredictionWheel'
import { getPredictionCandidates } from '../lib/predictionOptions'
import type { PredictionOption } from '../lib/predictionOptions'
import { predictionResource, runPredictionInference } from '../lib/predictionModel'
import type { ModelResources, TensorLike } from '../lib/predictionModel'
import { createPredictionPrompt, getPredictionInput, predictionPromptReducer } from '../lib/predictionPrompt'
import type { PredictionPreset, PredictionPrompt } from '../lib/predictionPrompt'
import { ModelLoadingStatus } from './ModelLoadingStatus'
import './NextTokenPredictionDemo.css'

type PredictionStatus = 'idle' | 'loading' | 'predicting' | 'ready' | 'failed'
type PredictionError = '' | 'empty-prompt' | 'load-failed' | 'predict-failed'

const MAX_PROMPT_TOKENS = 96
function clampTemperature(value: number) {
  return Math.max(0.2, Math.min(1.8, value))
}

function getTokenIds(inputIds: TensorLike) {
  const values = inputIds.tolist()

  if (!Array.isArray(values)) {
    return []
  }

  const row = Array.isArray(values[0]) ? values[0] : values

  return row.map((value) => Number(value))
}

function getNextLogits(logits: TensorLike, sequenceLength: number) {
  const vocabularySize = logits.dims[logits.dims.length - 1] ?? 0
  const finalTokenIndex = Math.max(0, sequenceLength - 1)
  const offset = finalTokenIndex * vocabularySize

  return Array.from({ length: vocabularySize }, (_, index) =>
    Number(logits.data[offset + index] ?? Number.NEGATIVE_INFINITY),
  )
}

function softmaxFromLogits(logits: number[], temperature: number) {
  const safeTemperature = clampTemperature(temperature)
  const scaled = logits.map((value) => value / safeTemperature)
  // Qwen's vocabulary exceeds the argument limit of Math.max(...values).
  const maxLogit = scaled.reduce((max, value) => Math.max(max, value), Number.NEGATIVE_INFINITY)
  const exps = scaled.map((value) => Math.exp(value - maxLogit))
  const total = exps.reduce((sum, value) => sum + value, 0)

  return exps.map((value) => (total === 0 ? 0 : value / total))
}

async function getRealPredictions(
  prompt: PredictionPrompt,
  temperature: number,
  resources: ModelResources,
) {
  const { model, tokenizer } = resources
  const inputs = tokenizer._call(getPredictionInput(prompt), {
    add_special_tokens: false,
    max_length: MAX_PROMPT_TOKENS,
    truncation: true,
  })
  const inputIds = inputs.input_ids
  const tokenIds = inputIds ? getTokenIds(inputIds) : []
  const sequenceLength =
    inputIds?.dims[inputIds.dims.length - 1] ?? tokenIds.length

  if (!inputIds || sequenceLength < 1) {
    throw new Error('empty-prompt')
  }

  const output = await model.forward(inputs)
  const logits = output.logits as TensorLike | undefined

  if (!logits) {
    throw new Error('predict-failed')
  }

  const nextLogits = getNextLogits(logits, sequenceLength)
  const probabilities = softmaxFromLogits(nextLogits, temperature)
  return getPredictionCandidates(probabilities).map(({ probability, tokenId }) => ({
    id: `${tokenId}`,
    probability,
    token: tokenizer.decode([tokenId], {
      clean_up_tokenization_spaces: false,
      skip_special_tokens: false,
    }),
  }))
}

export function NextTokenPredictionDemo() {
  const { t, i18n } = useLingui()
  const starterPhrases = useMemo<PredictionPreset[]>(() => [
    { id: 'cat', phrase: t`The cat sleeps on` },
    { id: 'quote', phrase: t`It was the best of times, it was the worst of` },
    {
      id: 'capital',
      phrase: t`The capital of France is`,
      context: t`The capital of Italy is Rome.\nThe capital of Germany is Berlin.`,
    },
  ], [t])
  const requestIdRef = useRef(0)
  const busyRef = useRef(false)
  const [realPrompt, dispatchPrompt] = useReducer(
    predictionPromptReducer,
    undefined,
    () => createPredictionPrompt(starterPhrases[0], i18n.locale),
  )
  const [temperature, setTemperature] = useState(0.8)
  const [realOptions, setRealOptions] = useState<PredictionOption[]>([])
  const [status, setStatus] = useState<PredictionStatus>('idle')
  const [error, setError] = useState<PredictionError>('')
  const [lastAddedToken, setLastAddedToken] = useState('')
  const isBusy = status === 'loading' || status === 'predicting'
  const temperatureExplanation =
    temperature < 1
      ? t`Favors the most likely tokens.`
      : temperature > 1
        ? t`Spreads probabilities more evenly.`
        : t`Keeps the model's original probabilities.`
  const statusMessage =
    status === 'loading'
      ? t`Loading Qwen in your browser. The first prediction may take a moment.`
      : status === 'predicting'
        ? t`Calculating the next-token distribution...`
        : status === 'ready'
          ? realOptions.length
            ? t`Choose a token from the wheel or list to continue.`
            : t`No tokens have at least 0.25% probability. Try another phrase or a lower temperature.`
          : status === 'failed'
            ? t`Click Predict to try again.`
            : t`Choose a phrase, then click Predict to begin.`
  const errorMessage =
    error === 'empty-prompt'
      ? t`Enter a prompt before asking the model for the next token.`
      : error === 'load-failed'
        ? t`The model could not be loaded. Check the network connection and try again.`
        : error === 'predict-failed'
          ? t`The model could not produce probabilities for that prompt.`
          : ''

  useEffect(() => () => {
    requestIdRef.current += 1
  }, [])

  useEffect(() => {
    if (realPrompt.locale === i18n.locale) return

    dispatchPrompt({ type: 'localize', presets: starterPhrases, locale: i18n.locale })
    clearPredictions()
  }, [i18n.locale, realPrompt.locale, starterPhrases])

  function clearPredictions() {
    requestIdRef.current += 1
    setRealOptions([])
    // A language change can invalidate a request while the model is still running.
    setStatus(busyRef.current ? 'predicting' : 'idle')
    setError('')
    setLastAddedToken('')
  }

  async function predictRealTokens(prompt = realPrompt) {
    // React state updates are batched; the ref also guards rapid input events.
    if (busyRef.current || prompt.locale !== i18n.locale) return
    setError('')

    if (!prompt.phrase.trim()) {
      setError('empty-prompt')
      return
    }

    const nextRequestId = ++requestIdRef.current
    const isCurrentRequest = () =>
      requestIdRef.current === nextRequestId && prompt.locale === i18n.locale
    let failureStage: PredictionError = 'load-failed'
    busyRef.current = true
    setStatus(predictionResource.getStatus() === 'ready' ? 'predicting' : 'loading')

    try {
      const resources = await predictionResource.load()
      if (!isCurrentRequest()) return

      failureStage = 'predict-failed'
      setStatus('predicting')
      const predictions = await runPredictionInference(async () => {
        if (!isCurrentRequest()) return []
        return getRealPredictions(prompt, temperature, resources)
      })
      if (!isCurrentRequest()) return

      setRealOptions(predictions)
      setStatus('ready')
    } catch (caughtError) {
      if (!isCurrentRequest()) return

      setError(
        caughtError instanceof Error && caughtError.message === 'empty-prompt'
          ? 'empty-prompt'
          : failureStage,
      )
      setStatus('failed')
    } finally {
      busyRef.current = false
      if (!isCurrentRequest()) setStatus('idle')
    }
  }

  function appendRealToken(option: PredictionOption) {
    if (busyRef.current || status !== 'ready') return

    const action = { type: 'append', token: option.token } as const
    const nextPrompt = predictionPromptReducer(realPrompt, action)
    dispatchPrompt(action)
    setLastAddedToken(option.token)
    void predictRealTokens(nextPrompt)
  }

  return (
    <section className="next-token-demo" aria-labelledby="next-token-demo-title">
      <div className="next-token-demo__header">
        <span className="next-token-label"><Trans>One token at a time</Trans></span>
        <h3 id="next-token-demo-title">
          <Trans>Next-token prediction wheel</Trans>
        </h3>
        <p>
          <Trans>
            Start a phrase, then choose its next token from the wheel or list. Each choice
            opens up new possibilities.
          </Trans>
        </p>
      </div>

      <div className="next-token-composer">
        <div className="next-token-toolbar">
          <div aria-label={t`Starter phrases`} className="next-token-starters" role="group">
            {starterPhrases.map((preset) => (
              <button
                aria-pressed={realPrompt.presetId === preset.id}
                disabled={isBusy}
                key={preset.id}
                onClick={() => {
                  dispatchPrompt({ type: 'select', preset, locale: i18n.locale })
                  clearPredictions()
                }}
                title={preset.phrase}
                type="button"
              >
                {preset.phrase}<span aria-hidden="true">…</span>
              </button>
            ))}
          </div>
          <div className="next-token-temperature">
            <label className="next-token-field">
              <span>
                <Trans>Temperature</Trans>
                <output>{temperature.toFixed(1)}</output>
              </span>
              <input
                aria-describedby="next-token-temperature-help"
                disabled={isBusy}
                max="1.8"
                min="0.2"
                onChange={(event) => {
                  setTemperature(Number(event.currentTarget.value))
                  clearPredictions()
                }}
                step="0.1"
                type="range"
                value={temperature}
              />
            </label>
            <p className="next-token-temperature-help" id="next-token-temperature-help">
              {temperatureExplanation}
            </p>
          </div>
        </div>

        <label className="next-token-field">
          <span><Trans>Your phrase</Trans></span>
          <textarea
            disabled={isBusy}
            onChange={(event) => {
              dispatchPrompt({ type: 'edit', phrase: event.currentTarget.value })
              clearPredictions()
            }}
            rows={Math.max(2, Math.min(6, realPrompt.phrase.split('\n').length))}
            value={realPrompt.phrase}
          />
        </label>
      </div>

      <div className="next-token-stage">
        {!isBusy && status !== 'failed' ? <ModelLoadingStatus resource={predictionResource} /> : null}
        <p className="next-token-status" role="status" aria-atomic="true">
          {lastAddedToken && status === 'ready' ? (
            <span className="next-token-sr-only">
              <Trans>Added {lastAddedToken} to your phrase.</Trans>{' '}
            </span>
          ) : null}
          {statusMessage}
        </p>
        {errorMessage ? <p className="next-token-error" role="alert">{errorMessage}</p> : null}
        <PredictionWheel
          busy={isBusy}
          disabled={status !== 'ready'}
          onPredict={() => { void predictRealTokens() }}
          onSelect={appendRealToken}
          options={realOptions}
        />
        <p className="next-token-caption">
          <Trans>
            The wheel shows up to five tokens, rescaled to total 100%. Tiny slices
            are omitted for readability. The list shows every token with at least
            0.25% probability and its original probability at this temperature.
          </Trans>
        </p>
      </div>
    </section>
  )
}
