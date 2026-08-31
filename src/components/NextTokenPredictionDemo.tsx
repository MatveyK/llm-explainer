import { useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './NextTokenPredictionDemo.css'

type PredictionOption = {
  color: string
  id: string
  isOther?: boolean
  probability: number
  token: string
}

type ModelOption = {
  dtype: 'q4'
  id: string
  label: string
}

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

const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'onnx-community/Qwen2.5-0.5B',
    label: 'Qwen2.5 0.5B',
    dtype: 'q4',
  },
  {
    id: 'Xenova/distilgpt2',
    label: 'DistilGPT-2',
    dtype: 'q4',
  },
]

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
const WHEEL_SIZE = 260
const WHEEL_RADIUS = 108
const WHEEL_CENTER = WHEEL_SIZE / 2

const modelCache = new Map<string, Promise<ModelResources>>()

function getModelResources(option: ModelOption) {
  const cached = modelCache.get(option.id)

  if (cached) {
    return cached
  }

  const resourcesPromise = import('@huggingface/transformers')
    .then(async ({ AutoModelForCausalLM, AutoTokenizer }) => {
      const [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(option.id),
        AutoModelForCausalLM.from_pretrained(option.id, {
          dtype: option.dtype,
        }),
      ])

      return {
        model: model as CausalModelLike,
        tokenizer: tokenizer as TokenizerLike,
      }
    })
    .catch((error: unknown) => {
      modelCache.delete(option.id)
      throw error
    })

  modelCache.set(option.id, resourcesPromise)
  return resourcesPromise
}

function formatProbability(value: number) {
  if (value >= 0.1) {
    return `${Math.round(value * 100)}%`
  }

  return `${(value * 100).toFixed(1)}%`
}

function makeDisplayToken(token: string) {
  if (token === '\n') {
    return '\\n'
  }

  if (token.trim().length === 0) {
    return token.replace(/ /g, 'space')
  }

  return token.replace(/\n/g, '\\n').replace(/^\s+/, '·')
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
  const maxLogit = Math.max(...scaled)
  const exps = scaled.map((value) => Math.exp(value - maxLogit))
  const total = exps.reduce((sum, value) => sum + value, 0)

  return exps.map((value) => (total === 0 ? 0 : value / total))
}

function polarToCartesian(angle: number, radius: number) {
  const radians = ((angle - 90) * Math.PI) / 180

  return {
    x: WHEEL_CENTER + radius * Math.cos(radians),
    y: WHEEL_CENTER + radius * Math.sin(radians),
  }
}

function describeArc(startAngle: number, endAngle: number) {
  const start = polarToCartesian(endAngle, WHEEL_RADIUS)
  const end = polarToCartesian(startAngle, WHEEL_RADIUS)
  const largeArcFlag = endAngle - startAngle <= 180 ? 0 : 1

  return [
    `M ${WHEEL_CENTER} ${WHEEL_CENTER}`,
    `L ${start.x} ${start.y}`,
    `A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`,
    'Z',
  ].join(' ')
}

function createWheelSlices(options: PredictionOption[]) {
  let cursor = 0

  return options.map((option) => {
    const startAngle = cursor * 360
    const endAngle = (cursor + option.probability) * 360

    cursor += option.probability
    return {
      ...option,
      endAngle,
      labelAngle: (startAngle + endAngle) / 2,
      path: describeArc(startAngle, endAngle),
      startAngle,
    }
  })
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
  modelOption: ModelOption,
  otherTokenLabel: string,
  temperature: number,
) {
  const { model, tokenizer } = await getModelResources(modelOption)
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
            token: otherTokenLabel,
          },
        ]
      : decoded,
  )
}

export function NextTokenPredictionDemo() {
  const { t } = useLingui()
  const requestIdRef = useRef(0)
  const [realPrompt, setRealPrompt] = useState('Le chat dort sur')
  const [selectedModelId, setSelectedModelId] = useState(MODEL_OPTIONS[0].id)
  const [temperature, setTemperature] = useState(0.8)
  const [realOptions, setRealOptions] = useState<PredictionOption[]>([])
  const [status, setStatus] = useState<PredictionStatus>('idle')
  const [error, setError] = useState<PredictionError>('')
  const selectedModel =
    MODEL_OPTIONS.find((option) => option.id === selectedModelId) ??
    MODEL_OPTIONS[0]
  const statusMessage =
    status === 'loading'
      ? t`Loading ${selectedModel.label} in the browser...`
      : status === 'predicting'
        ? t`Calculating the next-token distribution...`
        : status === 'ready'
          ? t`Choose a token to append it and immediately see the next wheel.`
          : t`Load a model to see real next-token probabilities.`
  const errorMessage =
    error === 'empty-prompt'
      ? t`Enter a prompt before asking the model for the next token.`
      : error === 'load-failed'
        ? t`The model could not be loaded. Check the network connection and try again.`
        : error === 'predict-failed'
          ? t`The model could not produce probabilities for that prompt.`
          : ''
  const isBusy = status === 'loading' || status === 'predicting'

  async function predictRealTokens(prompt = realPrompt) {
    const trimmedPrompt = prompt.trim()

    setError('')

    if (!trimmedPrompt) {
      setError('empty-prompt')
      return
    }

    const nextRequestId = requestIdRef.current + 1
    const isModelCached = modelCache.has(selectedModel.id)

    requestIdRef.current = nextRequestId
    setStatus(isModelCached ? 'predicting' : 'loading')

    try {
      const predictions = await getRealPredictions(
        trimmedPrompt,
        selectedModel,
        t`Other tokens`,
        temperature,
      )

      if (requestIdRef.current !== nextRequestId) {
        return
      }

      setRealOptions(predictions)
      setStatus('ready')
    } catch (caughtError) {
      if (requestIdRef.current !== nextRequestId) {
        return
      }

      setError(
        caughtError instanceof Error && caughtError.message === 'empty-prompt'
          ? 'empty-prompt'
          : isModelCached
            ? 'predict-failed'
            : 'load-failed',
      )
      setStatus('failed')
    }
  }

  function appendRealToken(option: PredictionOption) {
    if (option.isOther) {
      return
    }

    const nextPrompt = `${realPrompt}${option.token}`

    setRealPrompt(nextPrompt)
    setRealOptions([])
    void predictRealTokens(nextPrompt)
  }

  return (
    <section className="next-token-demo" aria-labelledby="next-token-demo-title">
      <div className="next-token-demo__header">
        <div>
          <h3 id="next-token-demo-title">
            <Trans>Next-token prediction wheel</Trans>
          </h3>
          <p>
            <Trans>
              Watch generation as a sequence of probability choices: inspect the
              wheel, append one token, and the next prediction appears
              automatically.
            </Trans>
          </p>
        </div>
      </div>

      <div className="next-token-demo__grid">
        <section className="next-token-card" aria-labelledby="real-wheel-title">
          <div className="next-token-card__header">
            <div>
              <span className="next-token-label">
                <Trans>Real model</Trans>
              </span>
              <h4 id="real-wheel-title">
                <Trans>Transformers.js probabilities</Trans>
              </h4>
            </div>
            <button
              disabled={isBusy}
              onClick={() => {
                void predictRealTokens()
              }}
              type="button"
            >
              {isBusy ? <Trans>Predicting...</Trans> : <Trans>Predict</Trans>}
            </button>
          </div>

          <label className="next-token-field">
            <span>
              <Trans>Prompt</Trans>
            </span>
            <textarea
              disabled={isBusy}
              onChange={(event) => {
                setRealPrompt(event.currentTarget.value)
                setRealOptions([])
                setStatus('idle')
                setError('')
              }}
              rows={3}
              value={realPrompt}
            />
          </label>

          <div className="next-token-controls">
            <label className="next-token-field">
              <span>
                <Trans>Model</Trans>
              </span>
              <select
                disabled={isBusy}
                onChange={(event) => {
                  setSelectedModelId(event.currentTarget.value)
                  setRealOptions([])
                  setStatus('idle')
                  setError('')
                }}
                value={selectedModelId}
              >
                {MODEL_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label} -{' '}
                    {option.id === 'Xenova/distilgpt2'
                      ? t`Fast English baseline`
                      : t`Multilingual / French`}
                  </option>
                ))}
              </select>
            </label>

            <label className="next-token-field">
              <span>
                <Trans>Temperature</Trans> {temperature.toFixed(1)}
              </span>
              <input
                disabled={isBusy}
                max="1.8"
                min="0.2"
                onChange={(event) =>
                  setTemperature(Number(event.currentTarget.value))
                }
                step="0.1"
                type="range"
                value={temperature}
              />
            </label>
          </div>

          <p className="next-token-status">{statusMessage}</p>
          {errorMessage ? (
            <p className="next-token-error">{errorMessage}</p>
          ) : null}

          {realOptions.length > 0 ? (
            <>
              <ProbabilityWheel
                ariaLabel={t`Real next-token probability wheel`}
                centerLabel={t`next`}
                centerSubLabel={t`token`}
                onSelect={appendRealToken}
                options={realOptions}
              />
              <PredictionList onSelect={appendRealToken} options={realOptions} />
            </>
          ) : (
            <div className="next-token-empty" aria-hidden="true">
              <div className="next-token-empty__wheel" />
            </div>
          )}
        </section>
      </div>
    </section>
  )
}

type ProbabilityWheelProps = {
  ariaLabel: string
  centerLabel: string
  centerSubLabel: string
  onSelect: (option: PredictionOption) => void
  options: PredictionOption[]
}

function ProbabilityWheel({
  ariaLabel,
  centerLabel,
  centerSubLabel,
  onSelect,
  options,
}: ProbabilityWheelProps) {
  const normalizedOptions = useMemo(() => normalizeOptions(options), [options])
  const slices = useMemo(
    () => createWheelSlices(normalizedOptions),
    [normalizedOptions],
  )

  return (
    <div className="next-token-wheel-wrap">
      <svg
        aria-label={ariaLabel}
        className="next-token-wheel"
        role="img"
        viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
      >
        <circle
          className="next-token-wheel__rim"
          cx={WHEEL_CENTER}
          cy={WHEEL_CENTER}
          r={WHEEL_RADIUS + 7}
        />
        {slices.map((slice) => {
          const labelPoint = polarToCartesian(slice.labelAngle, 68)
          const canSelect = !slice.isOther

          return (
            <g key={slice.id}>
              <path
                className="next-token-wheel__slice"
                d={slice.path}
                fill={slice.color}
                onClick={() => canSelect && onSelect(slice)}
                opacity={slice.isOther ? 0.62 : 1}
                role={canSelect ? 'button' : undefined}
                tabIndex={canSelect ? 0 : undefined}
                onKeyDown={(event) => {
                  if (canSelect && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault()
                    onSelect(slice)
                  }
                }}
              />
              {slice.probability >= 0.07 ? (
                <text
                  className="next-token-wheel__label"
                  dominantBaseline="middle"
                  textAnchor="middle"
                  x={labelPoint.x}
                  y={labelPoint.y}
                >
                  {formatProbability(slice.probability)}
                </text>
              ) : null}
            </g>
          )
        })}
        <circle
          className="next-token-wheel__hub"
          cx={WHEEL_CENTER}
          cy={WHEEL_CENTER}
          r="34"
        />
        <text
          className="next-token-wheel__hub-text"
          dominantBaseline="middle"
          textAnchor="middle"
          x={WHEEL_CENTER}
          y={WHEEL_CENTER - 4}
        >
          {centerLabel}
        </text>
        <text
          className="next-token-wheel__hub-subtext"
          dominantBaseline="middle"
          textAnchor="middle"
          x={WHEEL_CENTER}
          y={WHEEL_CENTER + 12}
        >
          {centerSubLabel}
        </text>
      </svg>
      <div className="next-token-pointer" aria-hidden="true" />
    </div>
  )
}

type PredictionListProps = {
  onSelect: (option: PredictionOption) => void
  options: PredictionOption[]
}

function PredictionList({ onSelect, options }: PredictionListProps) {
  return (
    <div className="next-token-options">
      {options.map((option) => (
        <button
          disabled={option.isOther}
          key={option.id}
          onClick={() => onSelect(option)}
          style={{ '--option-color': option.color } as CSSProperties}
          type="button"
        >
          <span className="next-token-swatch" />
          <span className="next-token-option-text">
            {makeDisplayToken(option.token)}
          </span>
          <strong>{formatProbability(option.probability)}</strong>
        </button>
      ))}
    </div>
  )
}
