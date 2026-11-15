import { createAuthorWorkerClient } from './authorWorkerClient'

const authorWorker = createAuthorWorkerClient(() => new Worker(
  new URL('./author.worker.ts', import.meta.url), { type: 'module' },
))

export const authorResource = authorWorker.resource
export const generateAuthorReply = authorWorker.generate

if (import.meta.hot) import.meta.hot.dispose(() => authorWorker.dispose())
