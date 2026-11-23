import type { AppLocale } from '../i18n'
import { getAttentionResource } from './attentionModel'
import { cacheAuthorModel } from './authorModelFiles'
import { embeddingResource } from './embeddingModel'
import { createModelResource } from './modelResource'
import { modelLoadQueue } from './modelLoadQueue'
import { authorModel, cpuOnly, generationSessions, qwenTokenizerResource } from './predictionModel'

export const authorFileResource = createModelResource(() => cacheAuthorModel(authorModel, cpuOnly(authorModel)))
const authorFiles = { key: 'author-files', load: authorFileResource.load } as const

export async function waitForAuthorDownload(signal: AbortSignal) {
  if (modelLoadQueue.getActive() !== authorFiles.key) return
  // Leave the resident wheel available while this request waits for the files.
  try { await modelLoadQueue.request(authorFiles, signal) }
  catch { signal.throwIfAborted() } // Cache failures fall back to the ordinary worker load.
}

export function preloadModels(locale: AppLocale) {
  modelLoadQueue.setBackground([
    generationSessions.wheelPreload,
    qwenTokenizerResource.step,
    embeddingResource.step,
    getAttentionResource(locale).step,
    authorFiles,
  ])
}
