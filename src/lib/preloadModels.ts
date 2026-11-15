import type { AppLocale } from '../i18n'
import { getAttentionResource } from './attentionModel'
import { embeddingResource } from './embeddingModel'
import { predictionResource } from './predictionModel'
import { authorResource } from './authorModel'
import { createPreloadQueue } from './preloadQueue'

const preload = createPreloadQueue()

export function preloadModels(locale: AppLocale) {
  // Each demo reports its own failure and retries through the same resource.
  return Promise.allSettled([
    preload(authorResource),
    preload(predictionResource),
    preload(embeddingResource),
    preload(getAttentionResource(locale)),
  ])
}
