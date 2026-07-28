import { useEffect, useId, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './AttentionMechanismExplorer.css'

type AttentionHeadId = 'previous' | 'content' | 'broad' | 'real'

type AttentionTokenKind = 'content' | 'function' | 'number' | 'punctuation'

type AttentionToken = {
  id: string
  kind: AttentionTokenKind
  label: string
  normalized: string
}

type AttentionWeight = {
  token: AttentionToken
  value: number
}

type AttentionMechanismExplorerProps = {
  initialText?: string
  maxTokens?: number
}

type TensorLike = {
  data: ArrayLike<number | bigint>
  dims: number[]
  tolist: () => unknown[]
}

type TokenizerLike = {
  decode: (
    tokenIds: number[] | bigint[],
    options?: {
      clean_up_tokenization_spaces?: boolean
      skip_special_tokens?: boolean
    },
  ) => string
  encode: (
    text: string,
    options?: {
      add_special_tokens?: boolean
    },
  ) => number[]
  tokenize: (
    text: string,
    options?: {
      add_special_tokens?: boolean
    },
  ) => string[]
  _call: (
    text: string,
    options?: {
      add_special_tokens?: boolean
      max_length?: number
      truncation?: boolean
    },
  ) => Record<string, TensorLike>
}

type ModelLike = {
  forward: (inputs: Record<string, unknown>) => Promise<Record<string, unknown>>
}

type TensorConstructor = new (
  type: 'int64',
  data: BigInt64Array,
  dims: number[],
) => TensorLike

type RealAttentionResources = {
  model: ModelLike
  Tensor: TensorConstructor
  tokenizer: TokenizerLike
}

type RealAttentionLayer = {
  heads: number[][][]
  layerIndex: number
}

type RealAttentionResult = {
  layers: RealAttentionLayer[]
  modelId: string
  sourceTokenCount: number
  suggestedHeadIndex: number
  suggestedLayerIndex: number
  suggestedQueryIndex: number
  tokens: AttentionToken[]
}

type RealAttentionStatus = 'idle' | 'loading' | 'ready' | 'running' | 'failed'

type RealAttentionError =
  | ''
  | 'load-failed'
  | 'run-failed'
  | 'missing-attentions'
  | 'too-few-tokens'

const DEFAULT_TEXT =
  'The tired cat sat on the warm mat because the cat wanted rest.'
const DEFAULT_MAX_TOKENS = 24
const REAL_MODEL_ID = 'dbernsohn/distilgpt2-onnx'
const REAL_MODEL_DTYPE = 'fp32'
const FLOW_HEIGHT = 280
const FLOW_TOP_Y = 56
const FLOW_BOTTOM_Y = 224
const FLOW_SIDE_PADDING = 65
const TOKEN_PATTERN =
  /[\p{L}\p{M}]+(?:[.'-][\p{L}\p{M}]+)*|\p{N}+(?:[.,]\p{N}+)*|[^\s]/gu

const FUNCTION_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'because',
  'but',
  'by',
  'ce',
  'ces',
  'dans',
  'de',
  'des',
  'du',
  'elle',
  'en',
  'et',
  'for',
  'he',
  'il',
  'in',
  'is',
  'it',
  'la',
  'le',
  'les',
  'of',
  'on',
  'or',
  'pour',
  'que',
  'qui',
  'she',
  'the',
  'to',
  'un',
  'une',
  'with',
])

const HEAD_IDS: AttentionHeadId[] = ['previous', 'content', 'broad', 'real']

let realAttentionResourcesPromise: Promise<RealAttentionResources> | null = null

function getRealAttentionResources() {
  realAttentionResourcesPromise ??= import('@huggingface/transformers').then(
    async ({ AutoModel, AutoTokenizer, Tensor }) => {
      const [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(REAL_MODEL_ID),
        AutoModel.from_pretrained(REAL_MODEL_ID, {
          dtype: REAL_MODEL_DTYPE,
          model_file_name: 'model',
        }),
      ])

      return {
        model: model as ModelLike,
        Tensor: Tensor as TensorConstructor,
        tokenizer: tokenizer as TokenizerLike,
      }
    },
  )

  return realAttentionResourcesPromise
}

function normalizeToken(token: string) {
  return token
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase()
}

function getTokenKind(label: string): AttentionTokenKind {
  const normalized = normalizeToken(label)

  if (/^\p{N}/u.test(label)) {
    return 'number'
  }

  if (!/[\p{L}\p{N}]/u.test(label)) {
    return 'punctuation'
  }

  return FUNCTION_WORDS.has(normalized) ? 'function' : 'content'
}

function parseTokens(input: string) {
  const matches = input.match(TOKEN_PATTERN) ?? []

  return matches.map((label, index) => ({
    id: `${label}-${index}`,
    kind: getTokenKind(label),
    label,
    normalized: normalizeToken(label),
  }))
}

function getFlowTokenX(index: number, count: number, width: number) {
  if (count <= 1) {
    return width / 2
  }

  return (
    FLOW_SIDE_PADDING +
    (index / (count - 1)) * (width - FLOW_SIDE_PADDING * 2)
  )
}

function getStableVariation(token: AttentionToken, index: number) {
  const hash = Array.from(token.normalized).reduce(
    (total, char) => total + char.charCodeAt(0),
    index * 17,
  )

  return (hash % 11) / 24
}

function sharesStem(a: AttentionToken, b: AttentionToken) {
  if (a.normalized.length < 4 || b.normalized.length < 4) {
    return false
  }

  return (
    a.normalized.slice(0, 4) === b.normalized.slice(0, 4) ||
    a.normalized.slice(-4) === b.normalized.slice(-4)
  )
}

function scorePreviousHead(
  tokens: AttentionToken[],
  queryIndex: number,
  keyIndex: number,
) {
  const key = tokens[keyIndex]
  const distance = queryIndex - keyIndex
  let score = keyIndex === queryIndex ? 0.95 : 0.22 / (distance + 1)

  if (distance === 1) {
    score += 2.6
  }

  if (key.kind === 'punctuation') {
    score *= 0.35
  }

  return score
}

function scoreContentHead(
  tokens: AttentionToken[],
  queryIndex: number,
  keyIndex: number,
) {
  const query = tokens[queryIndex]
  const key = tokens[keyIndex]
  const distance = queryIndex - keyIndex
  let score = 0.16 + 0.42 / (distance + 1)

  if (keyIndex === queryIndex) {
    score += 1.15
  }

  if (
    keyIndex !== queryIndex &&
    key.normalized.length > 1 &&
    key.normalized === query.normalized
  ) {
    score += 2.45
  }

  if (key.kind === query.kind) {
    score += 0.5
  }

  if (key.kind === 'content' && query.kind === 'content') {
    score += 0.45
  }

  if (sharesStem(query, key)) {
    score += 1.1
  }

  if (distance === 1) {
    score += 0.45
  }

  if (key.kind === 'punctuation') {
    score *= 0.38
  }

  return score
}

function scoreBroadHead(
  tokens: AttentionToken[],
  queryIndex: number,
  keyIndex: number,
) {
  const key = tokens[keyIndex]
  const distance = queryIndex - keyIndex
  let score = 0.72 + getStableVariation(key, keyIndex)

  score += 0.18 / (distance + 1)

  if (keyIndex === queryIndex) {
    score += 0.22
  }

  if (key.kind === 'punctuation') {
    score *= 0.5
  }

  return score
}

function getAttentionWeights(
  tokens: AttentionToken[],
  queryIndex: number,
  headId: AttentionHeadId,
): AttentionWeight[] {
  const rawScores = tokens.map((token, keyIndex) => {
    if (keyIndex > queryIndex) {
      return { token, value: 0 }
    }

    const score =
      headId === 'previous'
        ? scorePreviousHead(tokens, queryIndex, keyIndex)
        : headId === 'content'
          ? scoreContentHead(tokens, queryIndex, keyIndex)
          : scoreBroadHead(tokens, queryIndex, keyIndex)

    return { token, value: Math.max(0, score) }
  })
  const total = rawScores.reduce((sum, weight) => sum + weight.value, 0)

  if (total === 0) {
    return rawScores
  }

  return rawScores.map((weight) => ({
    ...weight,
    value: weight.value / total,
  }))
}

function createWeightsFromValues(tokens: AttentionToken[], values: number[]) {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0)

  if (total === 0) {
    return tokens.map((token) => ({ token, value: 0 }))
  }

  return tokens.map((token, index) => ({
    token,
    value: Math.max(0, values[index] ?? 0) / total,
  }))
}

function getTopWeights(weights: AttentionWeight[], count = 5) {
  return [...weights]
    .filter((weight) => weight.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, count)
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`
}

function truncateLabel(label: string) {
  return label.length > 10 ? `${label.slice(0, 9)}...` : label
}

function getFlowNodeWidth(label: string) {
  return Math.max(58, Math.min(108, 18 + truncateLabel(label).length * 8))
}

function getAttentionStroke(weight: number, maxWeight: number) {
  const intensity = maxWeight === 0 ? 0 : weight / maxWeight
  const red = Math.round(225 - intensity * 40)
  const green = Math.round(181 - intensity * 95)
  const blue = Math.round(78 - intensity * 30)

  return `rgb(${red} ${green} ${blue})`
}

function toAttentionToken(label: string, index: number): AttentionToken {
  return {
    id: `${label}-${index}`,
    kind: getTokenKind(label),
    label,
    normalized: normalizeToken(label),
  }
}

function getReadableModelToken(
  tokenizer: TokenizerLike,
  tokenId: number,
  fallback: string,
) {
  const decoded = tokenizer
    .decode([tokenId], {
      clean_up_tokenization_spaces: false,
      skip_special_tokens: false,
    })
    .replace(/\n/g, '\\n')

  return decoded.trim().length > 0 ? decoded : fallback
}

function flattenAttentionSource(value: unknown): TensorLike[] {
  if (!value || typeof value !== 'object') {
    return []
  }

  if ('dims' in value && 'data' in value) {
    return [value as TensorLike]
  }

  if (Array.isArray(value)) {
    return value.flatMap(flattenAttentionSource)
  }

  return []
}

function getAttentionLayerIndex(name: string) {
  const match = name.match(/attentions\.(\d+)/)

  return match ? Number(match[1]) : 0
}

function findAttentionTensors(
  outputs: Record<string, unknown>,
  sequenceLength: number,
) {
  const namedCandidates = Object.entries(outputs)
    .filter(([name]) => name.toLocaleLowerCase().includes('att'))
    .flatMap(([name, value]) =>
      flattenAttentionSource(value).map((tensor) => ({
        layerIndex: getAttentionLayerIndex(name),
        tensor,
      })),
    )
  const shapeCandidates = Object.values(outputs)
    .flatMap(flattenAttentionSource)
    .map((tensor) => ({ layerIndex: 0, tensor }))
  const candidates = namedCandidates.length > 0 ? namedCandidates : shapeCandidates

  return candidates
    .filter(({ tensor }) => {
      const dims = tensor.dims

      return (
        dims.length >= 4 &&
        dims[dims.length - 1] === sequenceLength &&
        dims[dims.length - 2] === sequenceLength
      )
    })
    .sort((a, b) => a.layerIndex - b.layerIndex)
}

function readAttentionLayers(
  attentionTensor: TensorLike,
  sequenceLength: number,
  fallbackLayerIndex: number,
) {
  const dims = attentionTensor.dims
  const headCount = dims[dims.length - 3] ?? 1
  const layerCount = dims.length >= 5 ? Math.max(1, dims[dims.length - 4] ?? 1) : 1
  const data = attentionTensor.data
  const matrixStride = sequenceLength * sequenceLength
  const headStride = headCount * matrixStride

  return Array.from({ length: layerCount }, (_, layerOffset) => ({
    layerIndex: dims.length >= 5 ? layerOffset : fallbackLayerIndex,
    heads: Array.from({ length: headCount }, (_, headIndex) => {
      const offset =
        dims.length >= 5
          ? layerOffset * headStride + headIndex * matrixStride
          : headIndex * matrixStride

      return Array.from({ length: sequenceLength }, (_, queryIndex) =>
        Array.from({ length: sequenceLength }, (_, keyIndex) =>
          Number(data[offset + queryIndex * sequenceLength + keyIndex] ?? 0),
        ),
      )
    }),
  }))
}

function getTokenIdsFromInput(inputIds: TensorLike) {
  const values = inputIds.tolist()[0]

  if (!Array.isArray(values)) {
    return []
  }

  return values.map((value) => Number(value))
}

function getPreferredQueryIndex(tokens: AttentionToken[]) {
  const pronouns = new Set([
    'ca',
    'ce',
    'cela',
    'elle',
    'elles',
    'he',
    'il',
    'ils',
    'it',
    'she',
    'that',
    'they',
    'this',
  ])
  const pronounIndex = tokens.findIndex(
    (token, index) => index > 1 && pronouns.has(token.normalized),
  )

  if (pronounIndex !== -1) {
    return pronounIndex
  }

  for (let index = tokens.length - 1; index >= 0; index -= 1) {
    if (tokens[index].kind !== 'punctuation') {
      return index
    }
  }

  return Math.max(0, tokens.length - 1)
}

function normalizeRow(row: number[], queryIndex: number) {
  const causalValues = row.map((value, keyIndex) =>
    keyIndex <= queryIndex ? Math.max(0, value) : 0,
  )
  const total = causalValues.reduce((sum, value) => sum + value, 0)

  if (total === 0) {
    return causalValues
  }

  return causalValues.map((value) => value / total)
}

function scoreRealHead(matrix: number[][], queryIndex: number) {
  const row = normalizeRow(matrix[queryIndex] ?? [], queryIndex)
  const candidateKeys = row
    .map((value, keyIndex) => ({ keyIndex, value }))
    .filter(({ keyIndex }) => keyIndex > 0 && keyIndex < queryIndex)
  const strongestEarlier = candidateKeys.reduce(
    (max, candidate) => Math.max(max, candidate.value),
    0,
  )
  const firstTokenWeight = row[0] ?? 0
  const selfWeight = row[queryIndex] ?? 0
  const entropy = row.reduce(
    (total, value) => (value > 0 ? total - value * Math.log2(value) : total),
    0,
  )

  return strongestEarlier * 2 + entropy * 0.08 - firstTokenWeight * 1.4 - selfWeight * 0.35
}

function chooseIllustrativeHead(layers: RealAttentionLayer[], queryIndex: number) {
  return layers.reduce(
    (best, layer) =>
      layer.heads.reduce((currentBest, matrix, headIndex) => {
        const score = scoreRealHead(matrix, queryIndex)

        return score > currentBest.score
          ? {
              headIndex,
              layerIndex: layer.layerIndex,
              score,
            }
          : currentBest
      }, best),
    {
      headIndex: 0,
      layerIndex: layers[0]?.layerIndex ?? 0,
      score: -Infinity,
    },
  )
}

async function runRealAttention(sourceText: string, maxTokens: number) {
  const { model, Tensor, tokenizer } = await getRealAttentionResources()
  const modelInputs = tokenizer._call(sourceText, {
    add_special_tokens: false,
    max_length: maxTokens,
    truncation: true,
  })
  const inputIds = modelInputs.input_ids
  const sequenceLength = inputIds?.dims[1] ?? 0
  const tokenIds = inputIds ? getTokenIdsFromInput(inputIds) : []

  if (sequenceLength < 1 || tokenIds.length < 1) {
    throw new Error('too-few-tokens')
  }

  const allTokenIds = tokenizer.encode(sourceText, { add_special_tokens: false })
  const attentionMask = new Tensor(
    'int64',
    new BigInt64Array(sequenceLength).fill(1n),
    [1, sequenceLength],
  )
  const positionIds = new Tensor(
    'int64',
    BigInt64Array.from({ length: sequenceLength }, (_, index) => BigInt(index)),
    [1, sequenceLength],
  )
  const outputs = await model.forward({
    input_ids: inputIds,
    attention_mask: attentionMask,
    position_ids: positionIds,
  })
  const attentionMatches = findAttentionTensors(outputs, sequenceLength)

  if (attentionMatches.length === 0) {
    throw new Error('missing-attentions')
  }
  const rawTokens = tokenizer.tokenize(sourceText, { add_special_tokens: false })
  const tokens = tokenIds.map((tokenId, index) =>
    toAttentionToken(
      getReadableModelToken(tokenizer, tokenId, rawTokens[index] ?? String(tokenId)),
      index,
    ),
  )
  const layers = attentionMatches.flatMap((attentionMatch) =>
    readAttentionLayers(
      attentionMatch.tensor,
      sequenceLength,
      attentionMatch.layerIndex,
    ),
  )
  const suggestedQueryIndex = getPreferredQueryIndex(tokens)
  const suggestedHead = chooseIllustrativeHead(layers, suggestedQueryIndex)

  return {
    layers,
    modelId: REAL_MODEL_ID,
    sourceTokenCount: allTokenIds.length,
    suggestedHeadIndex: suggestedHead.headIndex,
    suggestedLayerIndex: suggestedHead.layerIndex,
    suggestedQueryIndex,
    tokens,
  }
}

export function AttentionMechanismExplorer({
  initialText = DEFAULT_TEXT,
  maxTokens = DEFAULT_MAX_TOKENS,
}: AttentionMechanismExplorerProps) {
  const { t } = useLingui()
  const titleId = useId()
  const [input, setInput] = useState(initialText)
  const [headId, setHeadId] = useState<AttentionHeadId>('content')
  const [selectedIndex, setSelectedIndex] = useState(4)
  const [focusedKeyIndex, setFocusedKeyIndex] = useState<number | null>(null)
  const [realAttention, setRealAttention] =
    useState<RealAttentionResult | null>(null)
  const [realStatus, setRealStatus] = useState<RealAttentionStatus>('idle')
  const [realError, setRealError] = useState<RealAttentionError>('')
  const [realLayerIndex, setRealLayerIndex] = useState(0)
  const [realHeadIndex, setRealHeadIndex] = useState(0)
  const tokenLimit = Math.max(1, Math.floor(maxTokens))
  const sourceText = input.trim().length > 0 ? input : initialText
  const allTokens = useMemo(() => parseTokens(sourceText), [sourceText])
  const toyTokens = allTokens.slice(0, tokenLimit)
  const isRealHead = headId === 'real'
  const visibleTokens =
    isRealHead && realAttention ? realAttention.tokens : toyTokens
  const queryIndex = Math.min(selectedIndex, Math.max(visibleTokens.length - 1, 0))
  const selectedRealLayer = realAttention?.layers.find(
    (layer) => layer.layerIndex === realLayerIndex,
  )
  const selectedRealMatrix = selectedRealLayer?.heads[realHeadIndex]
  const weights = useMemo(
    () =>
      isRealHead
        ? createWeightsFromValues(
            visibleTokens,
            selectedRealMatrix?.[queryIndex] ?? [],
          )
        : getAttentionWeights(visibleTokens, queryIndex, headId),
    [headId, isRealHead, queryIndex, selectedRealMatrix, visibleTokens],
  )
  const queryToken = visibleTokens[queryIndex]
  const inspectedIndex = focusedKeyIndex ?? queryIndex
  const inspectedWeight = weights[inspectedIndex]
  const topWeights = getTopWeights(weights)
  const maxWeight = weights.reduce(
    (max, weight) => Math.max(max, weight.value),
    0,
  )
  const sourceTokenCount =
    isRealHead && realAttention ? realAttention.sourceTokenCount : allTokens.length
  const hiddenCount = Math.max(0, sourceTokenCount - visibleTokens.length)
  const fanWidth = Math.max(1000, visibleTokens.length * 76)
  const hasFirstTokenSink =
    isRealHead && realAttention && queryIndex > 1 && (weights[0]?.value ?? 0) > 0.45

  useEffect(() => {
    if (headId !== 'real') {
      return
    }

    if (realAttention) {
      setRealLayerIndex(realAttention.suggestedLayerIndex)
      setRealHeadIndex(realAttention.suggestedHeadIndex)
      setSelectedIndex((currentIndex) =>
        Math.min(
          realAttention.suggestedQueryIndex,
          Math.max(0, realAttention.tokens.length - 1),
        ),
      )
    }
  }, [headId, realAttention])

  function getHeadLabel(nextHeadId: AttentionHeadId) {
    if (nextHeadId === 'previous') {
      return t`Previous token`
    }

    if (nextHeadId === 'content') {
      return t`Content`
    }

    if (nextHeadId === 'broad') {
      return t`Broad`
    }

    return t`Real model`
  }

  function getHeadDescription() {
    if (headId === 'previous') {
      return t`This head mostly looks one step back, like a simple copying or continuation habit.`
    }

    if (headId === 'content') {
      return t`This head favors repeated words, similar word shapes, and content-bearing tokens.`
    }

    if (headId === 'broad') {
      return t`This head spreads attention across many earlier tokens instead of locking onto one.`
    }

    if (realAttention) {
      return t`Real attention from ${realAttention.modelId}, layer ${realLayerIndex + 1}, head ${realHeadIndex + 1}.`
    }

    return t`Load a small GPT-style model to inspect one real attention head.`
  }

  function getRealErrorMessage() {
    if (realError === 'load-failed') {
      return t`The model could not be loaded. Check the network connection and try again.`
    }

    if (realError === 'missing-attentions') {
      return t`This model export did not return attention tensors, so the toy heads are still available.`
    }

    if (realError === 'too-few-tokens') {
      return t`Enter at least one token before running the model.`
    }

    if (realError === 'run-failed') {
      return t`The model run failed. The toy heads are still available.`
    }

    return ''
  }

  async function loadRealModel() {
    setRealError('')
    setRealStatus('loading')

    try {
      await getRealAttentionResources()
      setRealStatus('ready')
    } catch {
      setRealError('load-failed')
      setRealStatus('failed')
    }
  }

  async function runRealModel() {
    setRealError('')
    setRealStatus((status) => (status === 'idle' ? 'loading' : 'running'))

    try {
      const result = await runRealAttention(sourceText, tokenLimit)

      setRealAttention(result)
      setRealLayerIndex(result.suggestedLayerIndex)
      setRealHeadIndex(result.suggestedHeadIndex)
      setSelectedIndex(
        Math.min(result.suggestedQueryIndex, Math.max(0, result.tokens.length - 1)),
      )
      setFocusedKeyIndex(null)
      setRealStatus('ready')
    } catch (error) {
      const message = error instanceof Error ? error.message : ''

      setRealError(
        message === 'missing-attentions'
          ? 'missing-attentions'
          : message === 'too-few-tokens'
            ? 'too-few-tokens'
            : realStatus === 'loading'
              ? 'load-failed'
              : 'run-failed',
      )
      setRealStatus('failed')
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className="attention-explorer"
      style={{ '--attention-fan-width': `${fanWidth}px` } as CSSProperties}
    >
      <div className="attention-explorer-header">
        <div>
          <h3 id={titleId}>
            <Trans>Attention fan</Trans>
          </h3>
          <p>
            <Trans>
              Edit the sentence, choose a head, then pick the token doing the
              looking.
            </Trans>
          </p>
        </div>
        <div
          aria-label={t`Attention head`}
          className="attention-head-tabs"
          role="tablist"
        >
          {HEAD_IDS.map((nextHeadId) => (
            <button
              aria-selected={headId === nextHeadId}
              key={nextHeadId}
              onClick={() => {
                setHeadId(nextHeadId)
                setFocusedKeyIndex(null)
              }}
              role="tab"
              type="button"
            >
              {getHeadLabel(nextHeadId)}
            </button>
          ))}
        </div>
      </div>

      <label className="attention-input">
        <span>
          <Trans>Text to inspect</Trans>
        </span>
        <textarea
          aria-label={t`Text to inspect`}
          onChange={(event) => {
            setInput(event.currentTarget.value)
            setSelectedIndex((currentIndex) =>
              Math.min(currentIndex, Math.max(0, tokenLimit - 1)),
            )
            setFocusedKeyIndex(null)
            setRealAttention(null)
          }}
          rows={3}
          value={input}
        />
      </label>

      {isRealHead ? (
        <div className="attention-real-controls">
          <button
            disabled={realStatus === 'loading' || realStatus === 'running'}
            onClick={realAttention ? runRealModel : loadRealModel}
            type="button"
          >
            {realStatus === 'loading'
              ? t`Loading model...`
              : realAttention
                ? t`Run model again`
                : t`Load real model`}
          </button>
          <button
            disabled={realStatus === 'loading' || realStatus === 'running'}
            onClick={runRealModel}
            type="button"
          >
            {realStatus === 'running' ? t`Running...` : t`Run model`}
          </button>
          <span>
            <Trans>Model:</Trans> {REAL_MODEL_ID}
          </span>
          {realAttention ? (
            <>
              <label>
                <Trans>Layer</Trans>
                <select
                  onChange={(event) =>
                    setRealLayerIndex(Number(event.currentTarget.value))
                  }
                  value={realLayerIndex}
                >
                  {realAttention.layers.map((layer) => (
                    <option key={layer.layerIndex} value={layer.layerIndex}>
                      {layer.layerIndex + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <Trans>Head</Trans>
                <select
                  onChange={(event) =>
                    setRealHeadIndex(Number(event.currentTarget.value))
                  }
                  value={realHeadIndex}
                >
                  {Array.from(
                    { length: selectedRealLayer?.heads.length ?? 0 },
                    (_, index) => (
                      <option key={index} value={index}>
                        {index + 1}
                      </option>
                    ),
                  )}
                </select>
              </label>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="attention-explorer-meta">
        <span>
          <Trans>Head:</Trans> {getHeadLabel(headId)}
        </span>
        <span>{getHeadDescription()}</span>
        <span>
          {hiddenCount > 0
            ? t`Showing ${visibleTokens.length} of ${sourceTokenCount} tokens.`
            : t`Showing ${visibleTokens.length} tokens.`}
        </span>
      </div>

      {isRealHead && realStatus === 'idle' ? (
        <p className="attention-real-note">
          <Trans>
            Real mode downloads the model in your browser only after you ask for
            it.
          </Trans>
        </p>
      ) : null}

      {isRealHead && !realAttention && realStatus === 'ready' ? (
        <p className="attention-real-note">
          <Trans>
            The model is loaded. Run it to replace the toy tokens with tokenizer
            tokens and real attention values.
          </Trans>
        </p>
      ) : null}

      {realError ? (
        <p className="attention-limit-note">{getRealErrorMessage()}</p>
      ) : null}

      {hasFirstTokenSink ? (
        <p className="attention-real-note">
          <Trans>
            This real head is mostly using the first token as an attention sink.
            Try another layer or head to inspect a more local pattern.
          </Trans>
        </p>
      ) : null}

      {hiddenCount > 0 ? (
        <p className="attention-limit-note">
          <Trans>
            Long input is capped so the lines stay readable. The hidden tokens
            are still in the text box, but this view only draws the first set.
          </Trans>
        </p>
      ) : null}

      <div
        aria-label={t`Causal attention fan`}
        className="attention-fan-viewport"
      >
        <div className="attention-fan-canvas">
          <svg
            aria-label={t`Attention flow diagram`}
            className="attention-fan-lines"
            role="img"
            viewBox={`0 0 ${fanWidth} ${FLOW_HEIGHT}`}
          >
            <text className="attention-flow-axis" x="22" y="24">
              <Trans>QUERY</Trans>
            </text>
            <text className="attention-flow-axis" x="22" y="270">
              <Trans>KEYS / VALUES</Trans>
            </text>

            {weights.map((weight, keyIndex) => {
              if (!queryToken || weight.value === 0) {
                return null
              }

              const queryX = getFlowTokenX(
                queryIndex,
                visibleTokens.length,
                fanWidth,
              )
              const keyX = getFlowTokenX(keyIndex, visibleTokens.length, fanWidth)
              const isInspected = inspectedIndex === keyIndex
              const opacity = isInspected
                ? 0.95
                : 0.12 + weight.value * 0.88
              const strokeWidth =
                1 + weight.value * 16

              return (
                <path
                  className="attention-flow-line"
                  d={`M ${queryX} ${FLOW_TOP_Y + 18} C ${queryX} 140, ${keyX} 140, ${keyX} ${FLOW_BOTTOM_Y - 18}`}
                  fill="none"
                  key={`${queryToken.id}-${weight.token.id}`}
                  opacity={opacity}
                  stroke={
                    isInspected
                      ? getAttentionStroke(weight.value, maxWeight)
                      : 'var(--attention-flow-accent)'
                  }
                  strokeLinecap="round"
                  strokeWidth={isInspected ? strokeWidth + 1 : strokeWidth}
                />
              )
            })}

            {queryToken ? (
              <g
                className="attention-flow-node attention-flow-node-query"
                transform={`translate(${getFlowTokenX(
                  queryIndex,
                  visibleTokens.length,
                  fanWidth,
                )} ${FLOW_TOP_Y})`}
              >
                <rect
                  height="36"
                  rx="8"
                  width={getFlowNodeWidth(queryToken.label)}
                  x={-getFlowNodeWidth(queryToken.label) / 2}
                  y="-18"
                />
                <text textAnchor="middle" y="4">
                  {truncateLabel(queryToken.label)}
                </text>
              </g>
            ) : null}

            {visibleTokens.map((token, index) => {
              const weight = weights[index]?.value ?? 0
              const isSelected = index === queryIndex
              const isFuture = index > queryIndex
              const x = getFlowTokenX(index, visibleTokens.length, fanWidth)
              const nodeWidth = getFlowNodeWidth(token.label)

              return (
                <g
                  aria-label={
                    isFuture
                      ? t`${token.label} is masked for this query`
                      : t`Select ${token.label}, attention ${formatPercent(weight)}`
                  }
                  aria-pressed={isSelected}
                  className="attention-flow-node"
                  data-future={isFuture}
                  data-selected={isSelected}
                  key={token.id}
                  onBlur={() => setFocusedKeyIndex(null)}
                  onClick={() => {
                    setSelectedIndex(index)
                    setFocusedKeyIndex(null)
                  }}
                  onFocus={() => setFocusedKeyIndex(index)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedIndex(index)
                      setFocusedKeyIndex(null)
                    }
                  }}
                  onMouseEnter={() => setFocusedKeyIndex(index)}
                  onMouseLeave={() => setFocusedKeyIndex(null)}
                  role="button"
                  tabIndex={0}
                  transform={`translate(${x} ${FLOW_BOTTOM_Y})`}
                >
                  <title>
                    {isFuture
                      ? t`Future token: masked`
                      : t`${token.label}: ${formatPercent(weight)} attention`}
                  </title>
                  <rect height="36" rx="8" width={nodeWidth} x={-nodeWidth / 2} y="-18" />
                  <text textAnchor="middle" y="4">
                    {truncateLabel(token.label)}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      <div className="attention-details">
        <div aria-live="polite" className="attention-inspector">
          <span className="attention-detail-label">
            <Trans>Inspecting</Trans>
          </span>
          <strong>{inspectedWeight?.token.label ?? queryToken?.label}</strong>
          <span>
            {inspectedIndex > queryIndex
              ? t`masked: future token`
              : t`${formatPercent(inspectedWeight?.value ?? 0)} of the query's attention`}
          </span>
        </div>

        <div className="attention-top-list">
          <span className="attention-detail-label">
            <Trans>Strongest keys</Trans>
          </span>
          <ol>
            {topWeights.map((weight) => (
              <li key={weight.token.id}>
                <span>{weight.token.label}</span>
                <strong>{formatPercent(weight.value)}</strong>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
