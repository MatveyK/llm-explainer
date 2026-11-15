import { createAuthorGenerator } from './authorGeneration'
import { AUTHOR_TOKENIZER_ID, createAuthorBackend } from './authorBackend'
import { createInferenceQueue } from './inferenceQueue'
import { createModelResource } from './modelResource'
import type { TokenizerLike } from './predictionModel'

const tokenizerResource = createModelResource(async () => {
  const { AutoTokenizer } = await import('@huggingface/transformers')
  return await AutoTokenizer.from_pretrained(AUTHOR_TOKENIZER_ID) as TokenizerLike
})
const backend = createAuthorBackend(async () => {
  const { createAuthorEngine } = await import('./authorWllamaRuntime')
  return createAuthorEngine()
})

// Both downloads start on page open and are shared by all author requests.
export const authorResource = {
  async load() {
    const [session] = await Promise.all([backend.resource.load(), tokenizerResource.load()])
    return session
  },
  getStatus() {
    const states = [backend.resource.getStatus(), tokenizerResource.getStatus()]
    if (states.includes('loading')) return 'loading' as const
    if (states.includes('failed')) return 'failed' as const
    return states.every((state) => state === 'ready') ? 'ready' as const : 'idle' as const
  },
  subscribe(listener: () => void) {
    const unsubscribeModel = backend.resource.subscribe(listener)
    const unsubscribeTokenizer = tokenizerResource.subscribe(listener)
    return () => { unsubscribeModel(); unsubscribeTokenizer() }
  },
}

export const generateAuthorReply = createAuthorGenerator({
  loadTokenizer: tokenizerResource.load,
  loadResources: backend.resource.load,
  recover: backend.recover,
  runExclusive: createInferenceQueue(),
})

