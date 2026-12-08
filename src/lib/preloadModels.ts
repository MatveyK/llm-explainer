import { showChaptersFiveAndSix } from '../chapters/visibility'
import type { AppLocale } from '../i18n'
import { getAttentionResource } from './attentionModel'
import { embeddingResource } from './embeddingModel'
import { predictionResource } from './predictionModel'

export function preloadModels(locale: AppLocale) {
  // Each demo reports its own failure and retries through the same resource.
  const loads: Promise<unknown>[] = [
    predictionResource.load(),
    embeddingResource.load(),
  ]
  if (showChaptersFiveAndSix) {
    loads.push(getAttentionResource(locale).load())
  }
  return Promise.allSettled(loads)
}
