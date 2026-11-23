import type { AppLocale } from '../i18n'
import { getAttentionResource } from './attentionModel'
import { embeddingResource } from './embeddingModel'

export function preloadModels(locale: AppLocale) {
  // Each demo reports its own failure and retries through the same resource.
  return Promise.allSettled([
    embeddingResource.load(),
    getAttentionResource(locale).load(),
  ])
}
