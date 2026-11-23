import { queuedResource } from './modelLoadQueue'
import type { AppLocale } from '../i18n'
import { createModelResource } from './modelResource'
import { loadTransformers } from './transformersRuntime'

export type AttentionArchitecture = 'causal-decoder' | 'bidirectional-encoder'

export type TensorLike = {
  data: ArrayLike<number | bigint>
  dims: number[]
  tolist: () => unknown[]
}

export type TokenizerCallOptions = {
  add_special_tokens?: boolean
  max_length?: number
  truncation?: boolean
}

export type TokenizerOutput = Record<string, TensorLike>

export type TokenizerLike = {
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

export type ModelLike = {
  forward: (inputs: Record<string, unknown>) => Promise<Record<string, unknown>>
}

export type TensorConstructor = new (
  type: 'int64',
  data: BigInt64Array,
  dims: number[],
) => TensorLike

export type RealAttentionResources = {
  model: ModelLike
  Tensor: TensorConstructor
  tokenizer: TokenizerLike
}

export type RealAttentionModelConfig = {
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

export const REAL_MODEL_CONFIGS: Record<AppLocale, RealAttentionModelConfig> = {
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

function createAttentionResource(config: RealAttentionModelConfig) {
  const tokenizerResource = createModelResource(async () => {
    const { AutoTokenizer } = await loadTransformers()
    return AutoTokenizer.from_pretrained(config.tokenizerModelId ?? config.modelId)
  })
  const modelResource = createModelResource(async () => {
    const { AutoConfig, AutoModel, Tensor } = await loadTransformers()
    const modelOptions: Record<string, unknown> = { dtype: config.dtype }

    if (config.modelFileName) modelOptions.model_file_name = config.modelFileName
    if (config.subfolder !== undefined) modelOptions.subfolder = config.subfolder
    if (config.configModelId) {
      modelOptions.config = await AutoConfig.from_pretrained(config.configModelId)
    }

    return {
      model: await AutoModel.from_pretrained(config.modelId, modelOptions) as ModelLike,
      Tensor: Tensor as TensorConstructor,
    }
  })

  return createModelResource<RealAttentionResources>(async () => {
    const tokenizer = await tokenizerResource.load()
    const resources = await modelResource.load()
    return { ...resources, tokenizer: tokenizer as TokenizerLike }
  })
}

// Creating a resource does not start a download; only load() does.
const attentionResources = {
  en: queuedResource('attention-en', createAttentionResource(REAL_MODEL_CONFIGS.en)),
  fr: queuedResource('attention-fr', createAttentionResource(REAL_MODEL_CONFIGS.fr)),
}

export function getAttentionResource(locale: AppLocale) {
  return attentionResources[locale]
}
