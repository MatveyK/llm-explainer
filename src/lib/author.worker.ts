import { authorResource, generateAuthorReply } from './authorService'
import type { AuthorWorkerEvent, AuthorWorkerRequest } from './authorWorkerProtocol'

const requests = new Map<number, AbortController>()
const post = (event: AuthorWorkerEvent) => self.postMessage(event)
authorResource.subscribe(() => post({ type: 'status', status: authorResource.getStatus() }))

async function handle(message: AuthorWorkerRequest) {
  if (message.type === 'cancel') {
    requests.get(message.id)?.abort()
    return
  }
  const { id } = message
  const controller = new AbortController()
  requests.set(id, controller)
  try {
    if (message.type === 'load') {
      const { backend } = await authorResource.load()
      post({ id, type: 'result', value: backend })
    } else {
      const value = await generateAuthorReply({
        locale: message.locale, prompt: message.prompt, signal: controller.signal,
        onText: (text) => post({ id, type: 'text', text }),
        onStage: (stage) => post({ id, type: 'stage', stage }),
        onPerformance: (metrics, backend) => post({ id, type: 'metrics', metrics, backend }),
      })
      post({ id, type: 'result', value })
    }
  } catch (error) {
    const caught = error instanceof Error ? error : new Error(String(error))
    post({ id, type: 'error', name: caught.name, message: caught.message })
  } finally { requests.delete(id) }
}

self.onmessage = ({ data }: MessageEvent<AuthorWorkerRequest>) => { void handle(data) }
