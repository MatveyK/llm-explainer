import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import type { AppLocale } from '../i18n'
import './AttentionMechanismExplorer.css'

type AttentionScenarioId =
  | 'previous-token'
  | 'nouns-entities'
  | 'repeated-name'
  | 'pronoun-object'
  | 'broad-context'

type AttentionViewMode = 'teaching' | 'real'
type AttentionArchitecture = 'causal-decoder' | 'bidirectional-encoder'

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

type TokenizerCallOptions = {
  add_special_tokens?: boolean
  max_length?: number
  truncation?: boolean
}

type TokenizerOutput = Record<string, TensorLike>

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
  _call?: (
    text: string,
    options?: TokenizerCallOptions,
  ) => Promise<TokenizerOutput> | TokenizerOutput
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
  architecture: AttentionArchitecture
  layers: RealAttentionLayer[]
  modelId: string
  modelLabel: string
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

type ScenarioTarget = {
  normalized: string
  occurrence?: number
  weight: number
}

type TeachingScenarioPattern = {
  query: Omit<ScenarioTarget, 'weight'>
  targets: ScenarioTarget[]
}

type TeachingScenarioCopy = {
  description: string
  label: string
}

type RealAttentionModelConfig = {
  addSpecialTokens?: boolean
  architecture: AttentionArchitecture
  configModelId?: string
  dtype: string
  label: string
  modelFileName?: string
  modelId: string
  requiresAttentionMask?: boolean
  requiresPositionIds?: boolean
  requiresTokenTypeIds?: boolean
  subfolder?: string
  tokenizerModelId?: string
}

const DEFAULT_MAX_TOKENS = 24
const FLOW_HEIGHT = 280
const FLOW_TOP_Y = 56
const FLOW_BOTTOM_Y = 224
const FLOW_SIDE_PADDING = 65
const TOKEN_PATTERN =
  /[\p{L}\p{M}]+(?:[.'-][\p{L}\p{M}]+)*|\p{N}+(?:[.,]\p{N}+)*|[^\s]/gu

const TEACHING_PHRASES: Record<AppLocale, string> = {
  en: 'Alice placed the red book on the table because Alice wanted to read it again.',
  fr: 'Alice a posé le livre rouge sur la table car Alice voulait le relire.',
}

const REAL_MODEL_EXAMPLES: Record<AppLocale, string> = {
  en: TEACHING_PHRASES.en,
  fr: TEACHING_PHRASES.fr,
}

const SCENARIO_IDS: AttentionScenarioId[] = [
  'previous-token',
  'nouns-entities',
  'repeated-name',
  'pronoun-object',
  'broad-context',
]

const SCENARIO_PATTERNS: Record<
  AttentionScenarioId,
  Record<AppLocale, TeachingScenarioPattern>
> = {
  'previous-token': {
    en: {
      query: { normalized: 'wanted' },
      targets: [{ normalized: 'alice', occurrence: 1, weight: 2.6 }],
    },
    fr: {
      query: { normalized: 'voulait' },
      targets: [{ normalized: 'alice', occurrence: 1, weight: 2.6 }],
    },
  },
  'nouns-entities': {
    en: {
      query: { normalized: 'read' },
      targets: [
        { normalized: 'book', weight: 2.7 },
        { normalized: 'table', weight: 1.65 },
        { normalized: 'alice', occurrence: 0, weight: 1.2 },
        { normalized: 'alice', occurrence: 1, weight: 1.1 },
      ],
    },
    fr: {
      query: { normalized: 'relire' },
      targets: [
        { normalized: 'livre', weight: 2.7 },
        { normalized: 'table', weight: 1.65 },
        { normalized: 'alice', occurrence: 0, weight: 1.2 },
        { normalized: 'alice', occurrence: 1, weight: 1.1 },
      ],
    },
  },
  'repeated-name': {
    en: {
      query: { normalized: 'alice', occurrence: 1 },
      targets: [{ normalized: 'alice', occurrence: 0, weight: 4 }],
    },
    fr: {
      query: { normalized: 'alice', occurrence: 1 },
      targets: [{ normalized: 'alice', occurrence: 0, weight: 4 }],
    },
  },
  'pronoun-object': {
    en: {
      query: { normalized: 'it' },
      targets: [
        { normalized: 'book', weight: 4.2 },
        { normalized: 'red', weight: 1.05 },
      ],
    },
    fr: {
      query: { normalized: 'le', occurrence: 1 },
      targets: [
        { normalized: 'livre', weight: 4.2 },
        { normalized: 'rouge', weight: 1.05 },
      ],
    },
  },
  'broad-context': {
    en: {
      query: { normalized: 'again' },
      targets: [],
    },
    fr: {
      query: { normalized: 'relire' },
      targets: [],
    },
  },
}

const REAL_MODEL_CONFIGS: Record<AppLocale, RealAttentionModelConfig> = {
  en: {
    architecture: 'causal-decoder',
    dtype: 'fp32',
    label: 'DistilGPT-2',
    modelFileName: 'model',
    modelId: 'dbernsohn/distilgpt2-onnx',
    requiresPositionIds: true,
  },
  fr: {
    addSpecialTokens: true,
    architecture: 'bidirectional-encoder',
    dtype: 'q8',
    configModelId: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
    label: 'Multilingual MiniLM',
    modelFileName: 'model',
    modelId: 'naranor/SetFit-Multilingual-ONNX-Router-V1',
    requiresTokenTypeIds: true,
    subfolder: '',
    tokenizerModelId: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
  },
}

const FUNCTION_WORDS = new Set([
  'a',
  'again',
  'an',
  'and',
  'as',
  'at',
  'because',
  'but',
  'by',
  'car',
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
  'sur',
  'the',
  'to',
  'un',
  'une',
  'with',
])

const realAttentionResourcesPromises = new Map<
  string,
  Promise<RealAttentionResources>
>()

function getRealModelCacheKey(config: RealAttentionModelConfig) {
  return [
    config.modelId,
    config.tokenizerModelId ?? config.modelId,
    config.configModelId ?? 'default-config',
    config.dtype,
    config.modelFileName ?? 'default-model',
    config.subfolder ?? 'onnx',
  ].join(':')
}

function getRealAttentionResources(config: RealAttentionModelConfig) {
  const cacheKey = getRealModelCacheKey(config)
  const cachedResources = realAttentionResourcesPromises.get(cacheKey)

  if (cachedResources) {
    return cachedResources
  }

  const resourcesPromise = import('@huggingface/transformers')
    .then(async ({ AutoConfig, AutoModel, AutoTokenizer, Tensor }) => {
      const modelOptions: Record<string, unknown> = {
        dtype: config.dtype,
      }
      const tokenizerModelId = config.tokenizerModelId ?? config.modelId
      const resolvedConfig = config.configModelId
        ? await AutoConfig.from_pretrained(config.configModelId)
        : null

      if (config.modelFileName) {
        modelOptions.model_file_name = config.modelFileName
      }

      if (config.subfolder !== undefined) {
        modelOptions.subfolder = config.subfolder
      }

      if (resolvedConfig) {
        modelOptions.config = resolvedConfig
      }

      const [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(tokenizerModelId),
        AutoModel.from_pretrained(config.modelId, modelOptions),
      ])

      return {
        model: model as ModelLike,
        Tensor: Tensor as TensorConstructor,
        tokenizer: tokenizer as TokenizerLike,
      }
    })
    .catch((error) => {
      realAttentionResourcesPromises.delete(cacheKey)
      throw error
    })

  realAttentionResourcesPromises.set(cacheKey, resourcesPromise)

  return resourcesPromise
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

  return matches.map((label, index) => toAttentionToken(label, index))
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

function getTokenOccurrence(tokens: AttentionToken[], tokenIndex: number) {
  return (
    tokens
      .slice(0, tokenIndex + 1)
      .filter((token) => token.normalized === tokens[tokenIndex].normalized)
      .length - 1
  )
}

function targetMatchesToken(
  target: Omit<ScenarioTarget, 'weight'>,
  tokens: AttentionToken[],
  tokenIndex: number,
) {
  const token = tokens[tokenIndex]

  if (!token || token.normalized !== target.normalized) {
    return false
  }

  return (
    target.occurrence === undefined ||
    getTokenOccurrence(tokens, tokenIndex) === target.occurrence
  )
}

function getTargetBoost(
  targets: ScenarioTarget[],
  tokens: AttentionToken[],
  keyIndex: number,
) {
  return targets.reduce(
    (boost, target) =>
      targetMatchesToken(target, tokens, keyIndex) ? boost + target.weight : boost,
    0,
  )
}

function getScenarioQueryIndex(
  tokens: AttentionToken[],
  scenarioId: AttentionScenarioId,
  locale: AppLocale,
) {
  const queryTarget = SCENARIO_PATTERNS[scenarioId][locale].query
  const foundIndex = tokens.findIndex((_, tokenIndex) =>
    targetMatchesToken(queryTarget, tokens, tokenIndex),
  )

  if (foundIndex !== -1) {
    return foundIndex
  }

  for (let index = tokens.length - 1; index >= 0; index -= 1) {
    if (tokens[index].kind !== 'punctuation') {
      return index
    }
  }

  return Math.max(0, tokens.length - 1)
}

function isNameLike(token: AttentionToken) {
  return token.normalized === 'alice' || /^[A-ZÀ-ÖØ-Þ]/.test(token.label)
}

function scoreTeachingScenario(
  tokens: AttentionToken[],
  queryIndex: number,
  keyIndex: number,
  scenarioId: AttentionScenarioId,
  locale: AppLocale,
) {
  const key = tokens[keyIndex]
  const distance = Math.max(0, queryIndex - keyIndex)
  const pattern = SCENARIO_PATTERNS[scenarioId][locale]
  let score = 0.08 + 0.18 / (distance + 1)

  if (key.kind === 'punctuation') {
    score *= 0.3
  }

  if (keyIndex === queryIndex) {
    score += scenarioId === 'broad-context' ? 0.2 : 0.35
  }

  if (scenarioId === 'previous-token') {
    score += keyIndex === queryIndex - 1 ? 3.4 : 0
  }

  if (scenarioId === 'nouns-entities') {
    score += key.kind === 'content' ? 0.58 : 0
    score += isNameLike(key) ? 0.7 : 0
  }

  if (scenarioId === 'repeated-name') {
    const query = tokens[queryIndex]

    if (key.normalized === query.normalized && keyIndex < queryIndex) {
      score += 1.7
    }
  }

  if (scenarioId === 'pronoun-object') {
    score += key.kind === 'content' ? 0.32 : 0
    score += distance === 1 ? 0.35 : 0
  }

  if (scenarioId === 'broad-context') {
    score += key.kind === 'punctuation' ? 0.05 : 0.72 + getStableVariation(key, keyIndex)
    score += isNameLike(key) ? 0.18 : 0
  }

  score += getTargetBoost(pattern.targets, tokens, keyIndex)

  return Math.max(0, score)
}

function getAttentionWeights(
  tokens: AttentionToken[],
  queryIndex: number,
  scenarioId: AttentionScenarioId,
  locale: AppLocale,
): AttentionWeight[] {
  const rawScores = tokens.map((token, keyIndex) => {
    if (keyIndex > queryIndex) {
      return { token, value: 0 }
    }

    return {
      token,
      value: scoreTeachingScenario(tokens, queryIndex, keyIndex, scenarioId, locale),
    }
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

function getTopWeights(weights: AttentionWeight[], count = 3) {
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
  const match = name.match(/attentions?\.(\d+)|attentions?[_-](\d+)/i)

  return match ? Number(match[1] ?? match[2]) : 0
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
    .map((tensor, layerIndex) => ({ layerIndex, tensor }))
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
  const isFiveDimensional = dims.length >= 5
  const batchFirst = isFiveDimensional && dims[0] === 1
  const layerCount = isFiveDimensional
    ? Math.max(1, batchFirst ? (dims[1] ?? 1) : (dims[0] ?? 1))
    : 1
  const batchCount = isFiveDimensional && !batchFirst ? Math.max(1, dims[1] ?? 1) : 1
  const data = attentionTensor.data
  const matrixStride = sequenceLength * sequenceLength
  const layerStride = batchCount * headCount * matrixStride

  return Array.from({ length: layerCount }, (_, layerOffset) => ({
    layerIndex: isFiveDimensional ? layerOffset : fallbackLayerIndex,
    heads: Array.from({ length: headCount }, (_, headIndex) => {
      const offset = isFiveDimensional
        ? batchFirst
          ? layerOffset * headCount * matrixStride + headIndex * matrixStride
          : layerOffset * layerStride + headIndex * matrixStride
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
    'la',
    'le',
    'les',
    'leur',
    'lui',
    'she',
    'that',
    'they',
    'this',
  ])

  for (let index = tokens.length - 1; index > 1; index -= 1) {
    if (pronouns.has(tokens[index].normalized)) {
      return index
    }
  }

  for (let index = tokens.length - 1; index >= 0; index -= 1) {
    if (tokens[index].kind !== 'punctuation') {
      return index
    }
  }

  return Math.max(0, tokens.length - 1)
}

function normalizeRow(
  row: number[],
  queryIndex: number,
  architecture: AttentionArchitecture,
) {
  const usableValues = row.map((value, keyIndex) =>
    architecture === 'causal-decoder' && keyIndex > queryIndex
      ? 0
      : Math.max(0, value),
  )
  const total = usableValues.reduce((sum, value) => sum + value, 0)

  if (total === 0) {
    return usableValues
  }

  return usableValues.map((value) => value / total)
}

function scoreRealHead(
  matrix: number[][],
  queryIndex: number,
  architecture: AttentionArchitecture,
) {
  const row = normalizeRow(matrix[queryIndex] ?? [], queryIndex, architecture)
  const candidateKeys = row
    .map((value, keyIndex) => ({ keyIndex, value }))
    .filter(
      ({ keyIndex }) =>
        keyIndex !== queryIndex &&
        !(architecture === 'causal-decoder' && keyIndex > queryIndex),
    )
  const strongestContext = candidateKeys.reduce(
    (max, candidate) => Math.max(max, candidate.value),
    0,
  )
  const firstTokenWeight = row[0] ?? 0
  const selfWeight = row[queryIndex] ?? 0
  const entropy = row.reduce(
    (total, value) => (value > 0 ? total - value * Math.log2(value) : total),
    0,
  )

  return (
    strongestContext * 2 +
    entropy * 0.08 -
    firstTokenWeight * 1.4 -
    selfWeight * 0.35
  )
}

function chooseIllustrativeHead(
  layers: RealAttentionLayer[],
  queryIndex: number,
  architecture: AttentionArchitecture,
) {
  return layers.reduce(
    (best, layer) =>
      layer.heads.reduce((currentBest, matrix, headIndex) => {
        const score = scoreRealHead(matrix, queryIndex, architecture)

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

function createInt64Tensor(
  Tensor: TensorConstructor,
  data: BigInt64Array,
  dims: number[],
) {
  return new Tensor('int64', data, dims)
}

class RealAttentionRunError extends Error {
  code: RealAttentionError

  constructor(code: RealAttentionError, message: string = code) {
    super(message)
    this.code = code
  }
}

function getRealAttentionErrorCode(error: unknown): RealAttentionError {
  if (error instanceof RealAttentionRunError) {
    return error.code
  }

  const message = error instanceof Error ? error.message : ''

  if (message === 'missing-attentions') {
    return 'missing-attentions'
  }

  if (message === 'too-few-tokens') {
    return 'too-few-tokens'
  }

  return 'run-failed'
}

async function tokenizeRealText(
  tokenizer: TokenizerLike,
  text: string,
  options: TokenizerCallOptions,
) {
  const callableTokenizer = tokenizer as TokenizerLike &
    ((
      text: string,
      options?: TokenizerCallOptions,
    ) => Promise<TokenizerOutput> | TokenizerOutput)

  if (typeof callableTokenizer === 'function') {
    return await callableTokenizer(text, options)
  }

  if (tokenizer._call) {
    return await tokenizer._call(text, options)
  }

  throw new RealAttentionRunError('run-failed')
}

async function runRealAttention(
  sourceText: string,
  maxTokens: number,
  config: RealAttentionModelConfig,
) {
  let resources: RealAttentionResources

  try {
    resources = await getRealAttentionResources(config)
  } catch (error) {
    throw new RealAttentionRunError('load-failed', String(error))
  }

  const { model, Tensor, tokenizer } = resources
  const addSpecialTokens = config.addSpecialTokens ?? false
  const modelInputs = await tokenizeRealText(tokenizer, sourceText, {
    add_special_tokens: addSpecialTokens,
    max_length: maxTokens,
    truncation: true,
  })
  const inputIds = modelInputs.input_ids
  const sequenceLength = inputIds?.dims[1] ?? 0
  const tokenIds = inputIds ? getTokenIdsFromInput(inputIds) : []

  if (sequenceLength < 1 || tokenIds.length < 1) {
    throw new RealAttentionRunError('too-few-tokens')
  }

  const allTokenIds = tokenizer.encode(sourceText, {
    add_special_tokens: addSpecialTokens,
  })
  const attentionMask =
    modelInputs.attention_mask ??
    createInt64Tensor(
      Tensor,
      new BigInt64Array(sequenceLength).fill(1n),
      [1, sequenceLength],
    )
  const modelFeeds: Record<string, unknown> = {
    input_ids: inputIds,
  }

  if (config.requiresAttentionMask ?? true) {
    modelFeeds.attention_mask = attentionMask
  }

  if (config.requiresPositionIds) {
    modelFeeds.position_ids = createInt64Tensor(
      Tensor,
      BigInt64Array.from({ length: sequenceLength }, (_, index) => BigInt(index)),
      [1, sequenceLength],
    )
  }

  if (config.requiresTokenTypeIds) {
    modelFeeds.token_type_ids =
      modelInputs.token_type_ids ??
      createInt64Tensor(
        Tensor,
        new BigInt64Array(sequenceLength).fill(0n),
        [1, sequenceLength],
      )
  }

  if (modelInputs.token_type_ids && !modelFeeds.token_type_ids) {
    modelFeeds.token_type_ids = modelInputs.token_type_ids
  }

  let outputs: Record<string, unknown>

  try {
    outputs = await model.forward(modelFeeds)
  } catch (error) {
    throw new RealAttentionRunError('run-failed', String(error))
  }

  const attentionMatches = findAttentionTensors(outputs, sequenceLength)

  if (attentionMatches.length === 0) {
    throw new RealAttentionRunError('missing-attentions')
  }

  const rawTokens = tokenizer.tokenize(sourceText, {
    add_special_tokens: addSpecialTokens,
  })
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
  const suggestedHead = chooseIllustrativeHead(
    layers,
    suggestedQueryIndex,
    config.architecture,
  )

  return {
    architecture: config.architecture,
    layers,
    modelId: config.modelId,
    modelLabel: config.label,
    sourceTokenCount: allTokenIds.length,
    suggestedHeadIndex: suggestedHead.headIndex,
    suggestedLayerIndex: suggestedHead.layerIndex,
    suggestedQueryIndex,
    tokens,
  }
}

export function AttentionMechanismExplorer({
  initialText,
  maxTokens = DEFAULT_MAX_TOKENS,
}: AttentionMechanismExplorerProps) {
  const { i18n, t } = useLingui()
  const activeLocale: AppLocale = i18n.locale === 'en' ? 'en' : 'fr'
  const titleId = useId()
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const fanViewportRef = useRef<HTMLDivElement>(null)
  const requestId = useRef(0)
  const tokenLimit = Math.max(1, Math.floor(maxTokens))
  const teachingPhrase = TEACHING_PHRASES[activeLocale]
  const realModelConfig = REAL_MODEL_CONFIGS[activeLocale]
  const teachingTokens = useMemo(
    () => parseTokens(teachingPhrase).slice(0, tokenLimit),
    [teachingPhrase, tokenLimit],
  )
  const [scenarioId, setScenarioId] =
    useState<AttentionScenarioId>('previous-token')
  const [viewMode, setViewMode] = useState<AttentionViewMode>('teaching')
  const [realInput, setRealInput] = useState(
    initialText ?? REAL_MODEL_EXAMPLES[activeLocale],
  )
  const [selectedIndex, setSelectedIndex] = useState(() =>
    getScenarioQueryIndex(teachingTokens, 'previous-token', activeLocale),
  )
  const [focusedKeyIndex, setFocusedKeyIndex] = useState<number | null>(null)
  const [realAttention, setRealAttention] =
    useState<RealAttentionResult | null>(null)
  const [realStatus, setRealStatus] = useState<RealAttentionStatus>('idle')
  const [realError, setRealError] = useState<RealAttentionError>('')
  const [realLayerIndex, setRealLayerIndex] = useState(0)
  const [realHeadIndex, setRealHeadIndex] = useState(0)
  const isRealMode = viewMode === 'real'
  const hasRealResult = isRealMode && realAttention !== null
  const isBusy = realStatus === 'loading' || realStatus === 'running'
  const showVisualization = !isRealMode || (hasRealResult && !isBusy && !realError)
  const visibleTokens = hasRealResult ? realAttention.tokens : teachingTokens
  const queryIndex = Math.min(selectedIndex, Math.max(visibleTokens.length - 1, 0))
  const selectedRealLayer = realAttention?.layers.find(
    (layer) => layer.layerIndex === realLayerIndex,
  )
  const selectedRealMatrix = selectedRealLayer?.heads[realHeadIndex]
  const activeArchitecture = hasRealResult
    ? realAttention.architecture
    : 'causal-decoder'
  const usesCausalMask = activeArchitecture === 'causal-decoder'
  const activeArchitectureLabel =
    activeArchitecture === 'causal-decoder'
      ? t`causal decoder`
      : t`bidirectional encoder`
  const weights = useMemo(
    () =>
      hasRealResult
        ? createWeightsFromValues(
            visibleTokens,
            selectedRealMatrix?.[queryIndex] ?? [],
          )
        : getAttentionWeights(
            visibleTokens,
            queryIndex,
            scenarioId,
            activeLocale,
          ),
    [
      activeLocale,
      hasRealResult,
      queryIndex,
      scenarioId,
      selectedRealMatrix,
      visibleTokens,
    ],
  )
  const queryToken = visibleTokens[queryIndex]
  const topWeights = getTopWeights(weights)
  const strongestIndex = weights.findIndex(
    (weight) => weight.token.id === topWeights[0]?.token.id,
  )
  const inspectedIndex = focusedKeyIndex ?? Math.max(0, strongestIndex)
  const inspectedWeight = weights[inspectedIndex]
  const sourceTokenCount = hasRealResult
    ? realAttention.sourceTokenCount
    : parseTokens(teachingPhrase).length
  const hiddenCount = Math.max(0, sourceTokenCount - visibleTokens.length)
  const fanWidth = Math.max(760, visibleTokens.length * 76)
  const hasFirstTokenSink =
    hasRealResult && queryIndex > 1 && (weights[0]?.value ?? 0) > 0.45

  function getTokenColor(tokenId: string) {
    const rank = topWeights.findIndex((weight) => weight.token.id === tokenId)
    return rank < 0 ? 'var(--attention-muted)' : `var(--attention-rank-${rank + 1})`
  }
  const scenarioCopies: Record<AttentionScenarioId, TeachingScenarioCopy> = {
    'previous-token': {
      description: t`The selected token looks mostly at its neighbor on the left.`,
      label: t`Previous token`,
    },
    'nouns-entities': {
      description: t`Names and objects receive more attention than connecting words.`,
      label: t`Nouns and names`,
    },
    'repeated-name': {
      description: t`The second mention of a name looks back to the first.`,
      label: t`Repeated name`,
    },
    'pronoun-object': {
      description: t`The pronoun looks back to the object it refers to.`,
      label: t`Pronoun link`,
    },
    'broad-context': {
      description: t`Attention is spread across several earlier tokens.`,
      label: t`Broad context`,
    },
  }
  const scenarioCopy = scenarioCopies[scenarioId]

  useEffect(() => {
    requestId.current += 1
    setViewMode('teaching')
    setScenarioId('previous-token')
    setRealInput(initialText ?? REAL_MODEL_EXAMPLES[activeLocale])
    setRealAttention(null)
    setRealError('')
    setRealStatus('idle')
    setRealLayerIndex(0)
    setRealHeadIndex(0)
    setFocusedKeyIndex(null)
    return () => {
      requestId.current += 1
    }
  }, [activeLocale, initialText, tokenLimit])

  useEffect(() => {
    if (viewMode !== 'teaching') {
      return
    }

    setSelectedIndex(getScenarioQueryIndex(teachingTokens, scenarioId, activeLocale))
    setFocusedKeyIndex(null)
  }, [activeLocale, scenarioId, teachingTokens, viewMode])

  useEffect(() => {
    if (!realAttention) {
      return
    }

    setRealLayerIndex((currentLayerIndex) =>
      realAttention.layers.some((layer) => layer.layerIndex === currentLayerIndex)
        ? currentLayerIndex
        : realAttention.suggestedLayerIndex,
    )
    setRealHeadIndex((currentHeadIndex) =>
      currentHeadIndex < (selectedRealLayer?.heads.length ?? 0)
        ? currentHeadIndex
        : Math.min(
            realAttention.suggestedHeadIndex,
            Math.max(0, (selectedRealLayer?.heads.length ?? 1) - 1),
          ),
    )
  }, [realAttention, selectedRealLayer?.heads.length])

  useEffect(() => {
    if (isRealMode) {
      editorRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
        block: 'center',
      })
      editorRef.current?.focus({ preventScroll: true })
    }
  }, [isRealMode])

  useEffect(() => {
    const viewport = fanViewportRef.current
    if (!viewport) return

    const centerQuery = () => {
      viewport.scrollLeft =
        getFlowTokenX(queryIndex, visibleTokens.length, fanWidth) -
        viewport.clientWidth / 2
    }
    centerQuery()
    const observer = new ResizeObserver(centerQuery)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [fanWidth, queryIndex, showVisualization, visibleTokens.length])

  function getRealErrorMessage() {
    if (realError === 'load-failed') {
      return t`The model could not be loaded. Check the network connection and try again.`
    }

    if (realError === 'missing-attentions') {
      return t`This model did not return attention weights. Try again or return to the example.`
    }

    if (realError === 'too-few-tokens') {
      return t`Enter at least one token before running the model.`
    }

    if (realError === 'run-failed') {
      return t`Analysis failed. Try again or return to the example.`
    }

    return ''
  }

  function selectScenario(nextScenarioId: AttentionScenarioId) {
    requestId.current += 1
    setRealStatus(realAttention ? 'ready' : 'idle')
    setRealError('')
    setScenarioId(nextScenarioId)
    setViewMode('teaching')
    setSelectedIndex(
      getScenarioQueryIndex(teachingTokens, nextScenarioId, activeLocale),
    )
    setFocusedKeyIndex(null)
  }

  function enterRealMode() {
    setViewMode('real')
    setSelectedIndex(realAttention?.suggestedQueryIndex ?? 0)
    setFocusedKeyIndex(null)
  }

  async function runRealModel() {
    const currentRequest = ++requestId.current
    const textToAnalyze = realInput.trim()

    if (!textToAnalyze) {
      setRealError('too-few-tokens')
      setRealStatus('failed')
      return
    }

    setRealError('')
    setRealStatus(
      realAttentionResourcesPromises.has(getRealModelCacheKey(realModelConfig))
        ? 'running'
        : 'loading',
    )

    try {
      const result = await runRealAttention(
        textToAnalyze,
        tokenLimit,
        realModelConfig,
      )

      if (currentRequest !== requestId.current) return

      setRealAttention(result)
      setRealLayerIndex(result.suggestedLayerIndex)
      setRealHeadIndex(result.suggestedHeadIndex)
      setSelectedIndex(
        Math.min(result.suggestedQueryIndex, Math.max(0, result.tokens.length - 1)),
      )
      setFocusedKeyIndex(null)
      setRealStatus('ready')
    } catch (error) {
      if (currentRequest !== requestId.current) return
      setRealError(getRealAttentionErrorCode(error))
      setRealStatus('failed')
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className="attention-explorer"
      style={{ '--attention-fan-width': `${fanWidth}px` } as CSSProperties}
    >
      <div className="attention-sentence-panel">
        <label className="attention-detail-label" htmlFor={isRealMode ? `${titleId}-input` : undefined} id={titleId}>
          {isRealMode ? <Trans>Your sentence</Trans> : <Trans>Example sentence</Trans>}
        </label>
        {isRealMode ? (
          <textarea
            id={`${titleId}-input`}
            ref={editorRef}
            disabled={isBusy}
            onChange={(event) => {
              requestId.current += 1
              setRealInput(event.currentTarget.value)
              setRealAttention(null)
              setRealError('')
              setRealStatus('idle')
              setFocusedKeyIndex(null)
            }}
            rows={3}
            value={realInput}
          />
        ) : <p>{teachingPhrase}</p>}
      </div>

      {isRealMode ? (
        <div className="attention-real-actions">
          <button disabled={isBusy || !realInput.trim()} onClick={runRealModel} type="button">
            {realStatus === 'loading' ? t`Loading model...`
              : realStatus === 'running' ? t`Analyzing...`
                : realError ? t`Try again` : t`Analyze attention`}
          </button>
          {hasRealResult && showVisualization ? (
            <div className="attention-real-selects">
              <label>
                <Trans>Layer</Trans>
                <select onChange={(event) => { setRealLayerIndex(Number(event.currentTarget.value)); setFocusedKeyIndex(null) }} value={realLayerIndex}>
                  {realAttention.layers.map((layer) => (
                    <option key={layer.layerIndex} value={layer.layerIndex}>{layer.layerIndex + 1}</option>
                  ))}
                </select>
              </label>
              <label>
                <Trans>Head</Trans>
                <select onChange={(event) => { setRealHeadIndex(Number(event.currentTarget.value)); setFocusedKeyIndex(null) }} value={realHeadIndex}>
                  {Array.from({ length: selectedRealLayer?.heads.length ?? 0 }, (_, index) => (
                    <option key={index} value={index}>{index + 1}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          <button className="attention-secondary-action" onClick={() => selectScenario(scenarioId)} type="button">
            <Trans>Back to example</Trans>
          </button>
        </div>
      ) : (
        <div aria-label={t`Attention scenario`} className="attention-scenario-tabs" role="group">
          {SCENARIO_IDS.map((nextScenarioId) => (
            <button
              aria-pressed={scenarioId === nextScenarioId}
              key={nextScenarioId}
              onClick={() => selectScenario(nextScenarioId)}
              type="button"
            >
              {scenarioCopies[nextScenarioId].label}
            </button>
          ))}
        </div>
      )}

      {!showVisualization ? (
        <div className="attention-empty-state" aria-busy={isBusy}>
          {realError ? <p role="alert">{getRealErrorMessage()}</p> : (
            <p role="status">
              {realStatus === 'loading' ? t`Loading the model. The first run can take a moment.`
                : realStatus === 'running' ? t`Reading your sentence…`
                  : t`Make this sentence your own, then analyze its attention.`}
            </p>
          )}
        </div>
      ) : (
        <div className="attention-visualization">
          <div className="attention-scenario-copy">
            <span className="attention-detail-label">
              {hasRealResult ? realAttention.modelLabel : t`Teaching example`}
            </span>
            <p>
              {hasRealResult
                ? usesCausalMask
                  ? t`This head reads the selected token and earlier tokens. Later tokens are masked.`
                  : t`This head can read tokens on either side of the selected token.`
                : scenarioCopy.description}
            </p>
          </div>
          {hasRealResult ? (
            <p className="attention-interpretation-note">
              <Trans>One head shows where it reads information, which may not match an obvious word relationship.</Trans>
            </p>
          ) : null}
          <div className="attention-diagram">
            <span className="attention-diagram-label"><Trans>SELECTED TOKEN</Trans></span>
            <div
              aria-label={usesCausalMask ? t`Causal attention fan` : t`Bidirectional attention fan`}
              className="attention-fan-viewport"
              ref={fanViewportRef}
            >
              <div className="attention-fan-canvas">
                <svg
                  aria-label={t`Attention flow diagram`}
                  className="attention-fan-lines"
                  role="group"
                  viewBox={`0 0 ${fanWidth} ${FLOW_HEIGHT}`}
                >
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
                    const isTop = topWeights.some((top) => top.token.id === weight.token.id)
                    const opacity = isInspected ? 1 : isTop ? 0.8 : 0.18
                    const strokeWidth = 1 + weight.value * 16

                    return (
                      <path
                        className="attention-flow-line"
                        d={`M ${queryX} ${FLOW_TOP_Y + 18} C ${queryX} 140, ${keyX} 140, ${keyX} ${FLOW_BOTTOM_Y - 18}`}
                        fill="none"
                        key={`${queryToken.id}-${weight.token.id}`}
                        opacity={opacity}
                        stroke={getTokenColor(weight.token.id)}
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
                    const isFuture = usesCausalMask && index > queryIndex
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
                        data-inspected={inspectedIndex === index}
                        data-top={topWeights.some((top) => top.token.id === token.id)}
                        style={{ '--attention-token-color': getTokenColor(token.id) } as CSSProperties}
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
            <span className="attention-diagram-label">
              {usesCausalMask ? <Trans>EARLIER TOKENS + ITSELF</Trans> : <Trans>AVAILABLE TOKENS</Trans>}
            </span>
          </div>

          <div className="attention-details">
            <div aria-live="polite" className="attention-inspector" style={{ '--attention-token-color': getTokenColor(inspectedWeight?.token.id ?? '') } as CSSProperties}>
              <span className="attention-detail-label"><Trans>Attention share</Trans></span>
              <div className="attention-token-pair">
                <span className="attention-query-label">{queryToken?.label}</span>
                <span aria-label={t`attends to`}>→</span>
                <span className="attention-destination-label">{inspectedWeight?.token.label}</span>
              </div>
              <strong className="attention-percentage">{formatPercent(inspectedWeight?.value ?? 0)}</strong>
              <span className="attention-inspector-note">
                {usesCausalMask && inspectedIndex > queryIndex
                  ? t`Masked: this token comes later.` : t`of the selected token’s attention`}
              </span>
            </div>
            <div className="attention-top-list">
              <span className="attention-detail-label"><Trans>Top attention tokens</Trans></span>
              <ol>
                {topWeights.map((weight, rank) => (
                  <li key={weight.token.id} style={{ '--attention-token-color': getTokenColor(weight.token.id) } as CSSProperties}>
                    <span className="attention-rank">#{rank + 1}</span>
                    <span className="attention-ranked-token" title={weight.token.label}>{weight.token.label}</span>
                    <strong>{formatPercent(weight.value)}</strong>
                    <div className="attention-weight-track" aria-hidden="true">
                      <span style={{ width: `${weight.value * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {hiddenCount > 0 ? (
            <p className="attention-limit-note">
              {t`Showing ${visibleTokens.length} of ${sourceTokenCount} tokens. Shorten the sentence to see every token.`}
            </p>
          ) : null}
          {hasFirstTokenSink ? (
            <p className="attention-real-note">
              <Trans>Most attention goes to the first token. Try another layer or head using the controls above.</Trans>
            </p>
          ) : null}
          {hasRealResult ? (
            <details className="attention-model-details">
              <summary><Trans>Model details</Trans></summary>
              <p>{realAttention.modelId} · {activeArchitectureLabel}</p>
            </details>
          ) : null}
        </div>
      )}

      {!isRealMode ? (
        <div className="attention-real-actions attention-real-entry">
          <button onClick={enterRealMode} type="button"><Trans>Try a real model</Trans><span aria-hidden="true"> →</span></button>
        </div>
      ) : null}
    </section>
  )
}
