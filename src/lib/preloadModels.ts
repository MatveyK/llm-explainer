import type { AppLocale } from '../i18n'
import { getAttentionResource } from './attentionModel'
import { embeddingResource } from './embeddingModel'
import { predictionResource } from './predictionModel'

export function preloadModels(locale: AppLocale) {
  // Each demo reports its own failure and retries through the same resource.
  return Promise.allSettled([
    predictionResource.load(),
    embeddingResource.load(),
    getAttentionResource(locale).load(),
  ])
}
