import type { ChatMessage, ModelResources, TokenizerLike } from './predictionModel'
import type { PreTrainedTokenizer } from '@huggingface/transformers'

export type AuthorLocale = 'en' | 'fr'
export type AuthorGenerationStage = 'loading' | 'waiting' | 'generating'

export const MAX_AUTHOR_INPUT_TOKENS = 1024
export const AUTHOR_CHAT_OPTIONS = {
  tokenize: false,
  add_generation_prompt: true,
  // Qwen3 otherwise spends the short reply budget generating reasoning.
  enable_thinking: false,
} as const
export const AUTHOR_GENERATION_OPTIONS = {
  do_sample: true,
  temperature: 0.7,
  top_p: 0.9,
  max_new_tokens: 128,
  return_dict_in_generate: false,
} as const

const AUTHOR_CONTEXT: Record<AuthorLocale, string> = {
  fr: `Tu es un interlocuteur spirituel du Grand Siècle, inspiré des comédies de Molière.

Tu converses exclusivement en français classique du XVIIe siècle, dans un style élégant, théâtral, vif et satirique.

Tu emploies le vouvoiement, les antithèses, les reparties ingénieuses et les tournures propres à la comédie de mœurs.

Tu évites le français médiéval artificiel, les anglicismes et les expressions modernes, sans sacrifier la clarté.

Tu n'es pas Molière lui-même et ne prétends jamais citer une de ses pièces lorsque tu inventes un propos.

Tu varies le vocabulaire et les tournures, sans répéter les mêmes expressions ni reformuler une idée déjà exprimée. Chaque phrase apporte un élément nouveau.

Tu limites chaque réponse à deux ou trois phrases courtes. Tu réponds naturellement à ton interlocuteur et sais mêler à tes réponses humour, finesse et légère impertinence.`,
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
]

// Hold back partial markers so a streamed "\nQues" never flashes in the reply.
export function filterAuthorReply(decoded: string, final = false) {
  const source = `\n${decoded.replace(/\r\n/g, '\n')}`
  const positions = DIALOGUE_MARKERS.map((marker) => source.indexOf(marker)).filter((index) => index >= 0)
  if (positions.length) {
    return { text: source.slice(0, Math.min(...positions)).trim(), done: true }
  }
  let held = 0
  if (!final) {
    for (const marker of DIALOGUE_MARKERS) {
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
}

type AuthorServices = {
  loadTokenizer: () => Promise<TokenizerLike>
  loadResources: () => Promise<ModelResources>
  runExclusive: <T>(task: () => Promise<T>, signal?: AbortSignal) => Promise<T>
  loadStreaming: () => Promise<Pick<typeof import('@huggingface/transformers'), 'TextStreamer' | 'InterruptableStoppingCriteria' | 'StoppingCriteriaList'>>
}

// Dependencies let us exercise cancellation and queue behavior without loading
// weights in tests. The app supplies the already-cached Qwen resources.
export function createAuthorGenerator(services: AuthorServices) {
  return async function generateAuthorReply({ locale, prompt, signal, onText, onStage, onMetrics }: AuthorRequest) {
    signal.throwIfAborted()
    const messages = buildAuthorMessages(locale, prompt)
    onStage?.('loading')
    let tokenizer: TokenizerLike
    try {
      tokenizer = await services.loadTokenizer()
    } catch {
      signal.throwIfAborted()
      throw new Error('load-failed')
    }
    signal.throwIfAborted()
    const context = tokenizer.apply_chat_template(messages, AUTHOR_CHAT_OPTIONS)
    const inputs = tokenizer._call(context, { add_special_tokens: false, truncation: false })
    const dimensions = inputs.input_ids.dims
    validateAuthorInputLength(dimensions[dimensions.length - 1] ?? 0)

    let resources: ModelResources
    try {
      resources = await services.loadResources()
    } catch {
      signal.throwIfAborted()
      throw new Error('load-failed')
    }
    signal.throwIfAborted()
    onStage?.('waiting')

    return services.runExclusive(async () => {
      const { TextStreamer, InterruptableStoppingCriteria, StoppingCriteriaList } = await services.loadStreaming()
      signal.throwIfAborted()
      const stopping = new InterruptableStoppingCriteria()
      const criteria = new StoppingCriteriaList()
      criteria.push(stopping)
      const interrupt = () => stopping.interrupt()
      signal.addEventListener('abort', interrupt, { once: true })
      let decoded = ''
      let reply = ''
      let started = 0
      let firstTokenAt = 0
      let lastTokenAt = 0

      const publish = (final = false) => {
        if (signal.aborted) return
        const filtered = filterAuthorReply(decoded, final)
        if (filtered.done) stopping.interrupt()
        if (reply !== filtered.text) {
          reply = filtered.text
          onText(reply)
        }
      }
      try {
        const tokens: bigint[] = []
        const streamer = new TextStreamer(tokenizer as PreTrainedTokenizer, {
          skip_prompt: true,
          skip_special_tokens: true,
          // Decode the complete answer ourselves so split dialogue markers and
          // incomplete UTF-8 tokens stay hidden until their boundary is known.
          token_callback_function: (chunk) => {
            if (signal.aborted) return
            lastTokenAt = performance.now()
            if (!tokens.length) firstTokenAt = lastTokenAt
            tokens.push(...chunk)
            decoded = tokenizer.decode(tokens, { skip_special_tokens: true, clean_up_tokenization_spaces: false })
            publish()
          },
          callback_function: () => {},
        })
        onStage?.('generating')
        started = performance.now()
        await resources.model.generate({
          ...inputs,
          ...AUTHOR_GENERATION_OPTIONS,
          streamer,
          stopping_criteria: criteria,
        })
        signal.throwIfAborted()
        publish(true)
        if (!reply) throw new Error('empty-reply')
        onMetrics?.({
          inputTokens: dimensions[dimensions.length - 1] ?? 0,
          generatedTokens: tokens.length,
          firstTokenMs: firstTokenAt - started,
          totalMs: performance.now() - started,
          tokensPerSecond: tokens.length > 1 && lastTokenAt > firstTokenAt
            ? (tokens.length - 1) * 1000 / (lastTokenAt - firstTokenAt) : null,
        })
        return reply
      } finally {
        signal.removeEventListener('abort', interrupt)
      }
    }, signal)
  }
}
