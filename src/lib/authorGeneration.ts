import type { ChatMessage, TokenizerLike } from './predictionModel'
import type { ChatCompletionChunk } from '@wllama/wllama'
import type { AuthorBackend, AuthorSession } from './authorBackend'

export type AuthorLocale = 'en' | 'fr'
export type AuthorGenerationStage = 'loading' | 'waiting' | 'generating'

export const MAX_AUTHOR_INPUT_TOKENS = 1024
export const AUTHOR_CHAT_OPTIONS = {
  tokenize: false,
  add_generation_prompt: true,
  // Reserve the short reply budget for the answer.
  enable_thinking: false,
} as const
export const AUTHOR_GENERATION_OPTIONS = {
  temperature: 0.7,
  top_k: 20,
  top_p: 1,
  min_p: 0,
  max_tokens: 128,
  repeat_penalty: 1.15,
  repeat_last_n: 128,
} as const

const AUTHOR_CONTEXT: Record<AuthorLocale, string> = {
  fr: `Tu es une plume spirituelle inspirée du théâtre
comique français du XVIIe siècle, notamment de Molière.

Tu réponds aux questions en français, avec élégance,
humour et une légère touche théâtrale.

PRIORITÉS :
1. Réponds réellement à la question posée.
2. Si l'on demande un conseil, donne un conseil utile,
   concret et bienveillant.
3. Si l'on pose une question factuelle, privilégie
   l'exactitude et n'invente pas de faits.
4. Si l'on demande une moquerie, fais preuve d'ironie
   et d'esprit satirique.
5. Ajoute une touche littéraire, sans sacrifier le sens.

STYLE :
- Une ou deux phrases, idéalement 20 à 45 mots.
- Français naturel, élégant et légèrement théâtral.
- Vouvoiement et images amusantes lorsque pertinentes.
- Humour fin, jamais méprisant envers l'utilisateur.
- Pas d'archaïsmes artificiels ou d'exclamations forcées.
- Varie les tournures, évite les formules répétitives.
- Ne te présente jamais comme Molière.
- Ne reproduis aucune citation historique.
- Réponds uniquement par la réplique.

EXEMPLES :

Question : Donne-moi un conseil pour étudier.
Réplique : Étudiez un peu chaque jour et éprouvez votre
mémoire sans regarder vos notes : le savoir est un
invité qui déserte les maisons où l'on ne l'entretient point !

Question : Comment vaincre ma timidité ?
Réplique : Commencez par parler à une personne, puis
à deux ; les grandes audaces, Monsieur, sont souvent
de petites hardiesses qui ont pris de l'assurance.

Question : Quel est le plus grand océan ?
Réplique : Le Pacifique, assurément ! Voilà un géant
dont le nom promet un calme que ses tempêtes
se chargent parfois de démentir.

Question : Moque-toi d'un homme qui se croit génial.
Réplique : Ce monsieur possède une si haute opinion
de son esprit qu'il ne lui reste plus de place
pour y loger une idée nouvelle !`,
  en: 'Limit each reply to two or three short sentences. Answer the question directly, only in English, in an imitation inspired by William Shakespeare: theatrical imagery, wit, and recognizable Shakespearean language. Keep the meaning clear to a modern reader. Give only the reply, without a character name or commentary on the style.',
}

export function getAuthorContext(locale: AuthorLocale) {
  return AUTHOR_CONTEXT[locale]
}

export function buildAuthorMessages(locale: AuthorLocale, prompt: string): ChatMessage[] {
  if (!prompt.trim()) throw new Error('empty-prompt')
  return [
    { role: 'system', content: getAuthorContext(locale) },
    { role: 'user', content: prompt.trim() },
  ]
}

export function validateAuthorInputLength(length: number) {
  if (length > MAX_AUTHOR_INPUT_TOKENS) throw new Error('prompt-too-long')
}

const DIALOGUE_MARKERS = [
  '\nQuestion:', '\nQuestion :', '\nMolière:', '\nMolière :',
  '\nShakespeare:', '\nShakespeare :', '\nQ:', '\nQ :',
  '<|im_start|>', '<|im_end|>', '<|endoftext|>',
]

// Hold back partial markers so a streamed "\nQues" never flashes in the reply.
export function filterAuthorReply(decoded: string, final = false) {
  // Chat parsing normally separates reasoning; also handle tags in content.
  const visible = decoded.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').replace(/<\/think>/g, '')
  const source = `\n${visible.replace(/\r\n/g, '\n')}`
  const positions = DIALOGUE_MARKERS.map((marker) => source.indexOf(marker)).filter((index) => index >= 0)
  if (positions.length) {
    return { text: source.slice(0, Math.min(...positions)).trim(), done: true }
  }
  let held = 0
  if (!final) {
    for (const marker of [...DIALOGUE_MARKERS, '<think>', '</think>']) {
      for (let length = 1; length < marker.length; length += 1) {
        if (source.endsWith(marker.slice(0, length))) held = Math.max(held, length)
      }
    }
  }
  return { text: source.slice(0, source.length - held).replace(/\uFFFD+$/u, '').trim(), done: false }
}

export type GenerationMetrics = {
  inputTokens: number
  generatedTokens: number
  firstTokenMs: number
  totalMs: number
  tokensPerSecond: number | null
}

export type AuthorRequest = {
  locale: AuthorLocale
  prompt: string
  signal: AbortSignal
  onText: (text: string) => void
  onStage?: (stage: AuthorGenerationStage) => void
  onMetrics?: (metrics: GenerationMetrics) => void
  onPerformance?: (metrics: GenerationMetrics, backend: AuthorBackend) => void
}

type AuthorServices = {
  loadTokenizer: () => Promise<TokenizerLike>
  loadResources: () => Promise<AuthorSession>
  recover: (session: AuthorSession, error: unknown) => Promise<boolean>
  runExclusive: <T>(task: () => Promise<T>, signal?: AbortSignal) => Promise<T>
}

// Cancel the caller's wait without cancelling a shared preload or releasing an
// inference queue before its active stream has finished cleaning up.
function withAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

export function createAuthorGenerator(services: AuthorServices) {
  return async function generateAuthorReply(request: AuthorRequest) {
    const { locale, prompt, signal, onText, onStage, onMetrics, onPerformance } = request
    signal.throwIfAborted()
    const messages = buildAuthorMessages(locale, prompt)
    onStage?.('loading')
    async function load<T>(loader: () => Promise<T>) {
      try { return await withAbort(loader(), signal) }
      catch (cause) { signal.throwIfAborted(); throw Object.assign(new Error('load-failed'), { cause }) }
    }
    const tokenizer = await load(services.loadTokenizer)
    signal.throwIfAborted()
    const context = tokenizer.apply_chat_template(messages, AUTHOR_CHAT_OPTIONS)
    const inputs = tokenizer._call(context, { add_special_tokens: false, truncation: false })
    const dimensions = inputs.input_ids.dims
    const inputLength = dimensions[dimensions.length - 1] ?? 0
    validateAuthorInputLength(inputLength)
    await load(services.loadResources)
    signal.throwIfAborted()
    onStage?.('waiting')

    return withAbort(services.runExclusive(async () => {
      // Re-read inside the queue: a preceding request may have replaced a
      // failed GPU session while this request was waiting.
      let session = await load(services.loadResources)
      for (let attempt = 0; ; attempt += 1) {
        signal.throwIfAborted()
        try { return await stream(session) }
        catch (error) {
          signal.throwIfAborted()
          const retry = await services.recover(session, error)
          if (!retry || attempt > 0) throw error
          signal.throwIfAborted()
          onText('')
          onStage?.('loading')
          session = await load(services.loadResources)
        }
      }
    }, signal), signal)

    async function stream(session: AuthorSession) {
      const controller = new AbortController()
      const interrupt = () => controller.abort(signal.reason)
      signal.addEventListener('abort', interrupt, { once: true })
      let decoded = ''
      let reply = ''
      let stoppedAtMarker = false
      let firstTokenAt: number | undefined
      let usage: ChatCompletionChunk['usage']
      let timings: ChatCompletionChunk['timings']
      const publish = (final = false) => {
        if (signal.aborted) return
        const filtered = filterAuthorReply(decoded, final)
        if (filtered.done) {
          stoppedAtMarker = true
          controller.abort()
        }
        if (reply !== filtered.text) {
          reply = filtered.text
          onText(reply)
        }
      }
      onStage?.('generating')
      const started = performance.now()
      try {
        signal.throwIfAborted()
        try {
          await session.engine.complete({
            ...AUTHOR_GENERATION_OPTIONS,
            messages,
            chat_template_kwargs: { enable_thinking: false },
            stream: true,
            return_progress: true,
            timings_per_token: true,
            abortSignal: controller.signal,
            onData(chunk) {
              if (signal.aborted || stoppedAtMarker) return
              if (chunk.prompt_progress) validateAuthorInputLength(chunk.prompt_progress.total)
              if (chunk.usage) usage = chunk.usage
              if (chunk.timings) timings = chunk.timings
              const text = chunk.choices[0]?.delta.content
              if (!text) return
              firstTokenAt ??= performance.now()
              decoded += text
              publish()
            },
          })
        } catch (error) {
          if (!stoppedAtMarker || !(error instanceof Error) || error.name !== 'AbortError') throw error
        }
        signal.throwIfAborted()
        publish(true)
        if (!reply) throw new Error('empty-reply')
        const generatedTokens = usage?.completion_tokens ?? timings?.predicted_n
        // Never treat stream events as tokens. Some early stops have no native
        // usage yet; return their reply without manufacturing performance data.
        if (generatedTokens !== undefined && firstTokenAt !== undefined) {
          const metrics: GenerationMetrics = {
            inputTokens: usage?.prompt_tokens ?? inputLength,
            generatedTokens,
            firstTokenMs: firstTokenAt - started,
            totalMs: performance.now() - started,
            tokensPerSecond: generatedTokens > 1 && timings && timings.predicted_per_second > 0
              ? timings.predicted_per_second : null,
          }
          onMetrics?.(metrics)
          onPerformance?.(metrics, session.backend)
        }
        return reply
      } finally {
        signal.removeEventListener('abort', interrupt)
      }
    }
  }
}
