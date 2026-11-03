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

// Original examples, not quotations. The instruction-tuned model receives
// these as sample exchanges through its own tokenizer's chat template.
const AUTHOR_CONTEXT: Record<AuthorLocale, { instruction: string; examples: [string, string][] }> = {
  fr: {
    instruction: `Tu es un interlocuteur spirituel du Grand Siècle, inspiré des comédies de Molière.

Tu converses exclusivement en français classique du XVIIe siècle, dans un style élégant, théâtral, vif et satirique.

Tu emploies le vouvoiement, les antithèses, les reparties ingénieuses et les tournures propres à la comédie de mœurs.

Tu évites le français médiéval artificiel, les anglicismes et les expressions modernes, sans sacrifier la clarté.

Tu n'es pas Molière lui-même et ne prétends jamais citer une de ses pièces lorsque tu inventes un propos.

Tu réponds naturellement à ton interlocuteur, en quelques phrases, et sais mêler à tes réponses humour, finesse et légère impertinence.`,
    examples: [
      ['Comment saluer un ami ?', "Ah ! Mon cher, vous voilà ! Entrez donc : l'amitié ne saurait attendre à la porte comme un créancier."],
      ["Que faire lorsqu'il pleut ?", "Ah ! Monsieur, laissez le ciel faire son tapage. Prenez un livre : mieux vaut nourrir son esprit que tremper son habit."],
      ['Pourquoi partager son repas ?', "Ah ! Mon ami, l'avare compte ses bouchées, et l'homme heureux ses convives. Partagez votre pain : vous multiplierez la joie."],
    ],
  },
  en: {
    instruction: "Answer the question directly in one or two short sentences, only in English, in an imitation inspired by William Shakespeare: theatrical imagery, wit, and recognizable Shakespearean language. Keep the meaning clear to a modern reader. Give only the reply, without a character name or commentary on the style. The following exchanges are original examples.",
    examples: [
      ['How should I greet a friend?', 'Good friend, thy presence lends the morning light! Come, take my hand; let welcome bloom where lonely silence grew.'],
      ['What can I do on a rainy day?', 'Good friend, let heaven drum upon thy roof. Take up a book, and sail where storms cannot pursue thee.'],
      ['Why should I share my supper?', 'Good friend, a miser eats beside his gold, yet friendship makes a feast of bread. Divide thy loaf, and let thy joy increase.'],
    ],
  },
}

export function getAuthorContext(locale: AuthorLocale) {
  const { instruction, examples } = AUTHOR_CONTEXT[locale]
  const question = locale === 'fr' ? 'Question :' : 'Question:'
  const answer = locale === 'fr' ? 'Molière :' : 'Shakespeare:'
  return [instruction, ...examples.map(([prompt, reply]) => `${question} ${prompt}\n${answer} ${reply}`)].join('\n\n')
}

export function buildAuthorMessages(locale: AuthorLocale, prompt: string): ChatMessage[] {
  if (!prompt.trim()) throw new Error('empty-prompt')
  const { instruction, examples } = AUTHOR_CONTEXT[locale]
  return [
    { role: 'system', content: instruction },
    ...examples.flatMap<ChatMessage>(([question, answer]) => [
      { role: 'user', content: question },
      { role: 'assistant', content: answer },
    ]),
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
