import { useEffect, useRef, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { PredictionWheel } from './PredictionWheel'
import type { PredictionOption } from './PredictionWheel'
import './NextTokenPredictionDemo.css'

type TensorLike = {
  data: ArrayLike<number | bigint>
  dims: number[]
  tolist: () => unknown
}

type TokenizerLike = {
  decode: (
    tokenIds: number[] | bigint[] | TensorLike,
    options?: {
      clean_up_tokenization_spaces?: boolean
      skip_special_tokens?: boolean
    },
  ) => string
  _call: (
    text: string,
    options?: {
      add_special_tokens?: boolean
      max_length?: number
      truncation?: boolean
    },
  ) => Record<string, TensorLike>
}

type CausalModelLike = {
  forward: (inputs: Record<string, unknown>) => Promise<Record<string, unknown>>
}

type ModelResources = {
  model: CausalModelLike
  tokenizer: TokenizerLike
}

type PredictionStatus = 'idle' | 'loading' | 'predicting' | 'ready' | 'failed'
type PredictionError = '' | 'empty-prompt' | 'load-failed' | 'predict-failed'

const MODEL = {
  id: 'onnx-community/Qwen2.5-0.5B',
  dtype: 'q4',
} as const

const COLORS = [
  '#b94432',
  '#1d5f8f',
  '#2f6f66',
  '#e2b84f',
  '#7b5fb2',
  '#c7633f',
  '#4e7f45',
  '#5a6872',
]
const MAX_PROMPT_TOKENS = 96
const TOP_K = 7
const MIN_VISIBLE_PROBABILITY = 0.0025
let modelResources: Promise<ModelResources> | undefined

function getModelResources() {
  if (modelResources) {
    return modelResources
  }

  modelResources = import('@huggingface/transformers')
    .then(async ({ AutoModelForCausalLM, AutoTokenizer }) => {
      const [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(MODEL.id),
        AutoModelForCausalLM.from_pretrained(MODEL.id, {
          dtype: MODEL.dtype,
        }),
      ])

      return {
        model: model as CausalModelLike,
        tokenizer: tokenizer as TokenizerLike,
      }
    })
    .catch((error: unknown) => {
      modelResources = undefined
      throw error
    })

  return modelResources
}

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

function normalizeOptions(options: PredictionOption[]) {
  const total = options.reduce((sum, option) => sum + option.probability, 0)

  if (total === 0) {
    return options
  }

  return options.map((option) => ({
    ...option,
    probability: option.probability / total,
  }))
}

async function getRealPredictions(
  prompt: string,
  temperature: number,
  resources: ModelResources,
) {
  const { model, tokenizer } = resources
  const inputs = tokenizer._call(prompt, {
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
  const topPredictions = probabilities
    .map((probability, tokenId) => ({ probability, tokenId }))
    .sort((a, b) => b.probability - a.probability)
    .slice(0, TOP_K)
    .filter(({ probability }) => probability >= MIN_VISIBLE_PROBABILITY)
  const visibleMass = topPredictions.reduce(
    (sum, prediction) => sum + prediction.probability,
    0,
  )
  const decoded = topPredictions.map(({ probability, tokenId }, index) => ({
    color: COLORS[index % COLORS.length],
    id: `${tokenId}`,
    probability,
    token: tokenizer.decode([tokenId], {
      clean_up_tokenization_spaces: false,
      skip_special_tokens: false,
    }),
  }))

  return normalizeOptions(
    visibleMass < 0.995
      ? [
          ...decoded,
          {
            color: '#d8d1c6',
            id: 'other',
            isOther: true,
            probability: Math.max(0, 1 - visibleMass),
            token: '',
          },
        ]
      : decoded,
  )
}

export function NextTokenPredictionDemo() {
  const { t } = useLingui()
  const starterPhrases = [
    t`The cat sleeps on`,
    t`Once upon a`,
    t`The capital of Italy is Rome.\nThe capital of Germany is Berlin.\nThe capital of France is`,
  ]
  const requestIdRef = useRef(0)
  const busyRef = useRef(false)
  const [realPrompt, setRealPrompt] = useState(() => starterPhrases[0])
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
          ? t`Choose a token on the wheel to continue.`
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

  function clearPredictions() {
    requestIdRef.current += 1
    setRealOptions([])
    setStatus('idle')
    setError('')
    setLastAddedToken('')
  }

  async function predictRealTokens(prompt = realPrompt) {
    // React state updates are batched; the ref also guards rapid input events.
    if (busyRef.current) return
    setError('')

    if (!prompt.trim()) {
      setError('empty-prompt')
      return
    }

    const nextRequestId = ++requestIdRef.current
    let failureStage: PredictionError = 'load-failed'
    busyRef.current = true
    setStatus(modelResources ? 'predicting' : 'loading')

    try {
      const resources = await getModelResources()
      if (requestIdRef.current !== nextRequestId) return

      failureStage = 'predict-failed'
      setStatus('predicting')
      const predictions = await getRealPredictions(prompt, temperature, resources)
      if (requestIdRef.current !== nextRequestId) return

      setRealOptions(predictions)
      setStatus('ready')
    } catch (caughtError) {
      if (requestIdRef.current !== nextRequestId) return

      setError(
        caughtError instanceof Error && caughtError.message === 'empty-prompt'
          ? 'empty-prompt'
          : failureStage,
      )
      setStatus('failed')
    } finally {
      busyRef.current = false
    }
  }

  function appendRealToken(option: PredictionOption) {
    if (option.isOther || busyRef.current || status !== 'ready') return

    const nextPrompt = `${realPrompt}${option.token}`
    setRealPrompt(nextPrompt)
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
            Start a phrase, then choose its next token on the wheel. Each choice
            opens up new possibilities.
          </Trans>
        </p>
      </div>

      <div className="next-token-composer">
        <div aria-label={t`Starter phrases`} className="next-token-starters" role="group">
          {starterPhrases.map((phrase, index) => (
            <button
              aria-pressed={realPrompt === phrase}
              disabled={isBusy}
              key={index}
              onClick={() => {
                setRealPrompt(phrase)
                clearPredictions()
              }}
              title={phrase}
              type="button"
            >
              {phrase}<span aria-hidden="true">…</span>
            </button>
          ))}
        </div>

        <label className="next-token-field">
          <span><Trans>Your phrase</Trans></span>
          <textarea
            disabled={isBusy}
            onChange={(event) => {
              setRealPrompt(event.currentTarget.value)
              clearPredictions()
            }}
            rows={Math.max(2, Math.min(6, realPrompt.split('\n').length))}
            value={realPrompt}
          />
        </label>

        <div className="next-token-controls">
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
          <button
            className="next-token-predict"
            disabled={isBusy}
            onClick={() => { void predictRealTokens() }}
            type="button"
          >
            {isBusy ? <Trans>Predicting...</Trans> : <Trans>Predict</Trans>}
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      <div className="next-token-stage">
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
          onSelect={appendRealToken}
          options={realOptions}
        />
        <p className="next-token-caption">
          <Trans>
            Larger slices mean more likely tokens. A token can be a word, part of
            a word, or punctuation.
          </Trans>
        </p>
      </div>
    </section>
  )
}
