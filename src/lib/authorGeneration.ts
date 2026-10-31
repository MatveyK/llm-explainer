import type { ModelResources, TokenizerLike } from './predictionModel'
import type { PreTrainedTokenizer } from '@huggingface/transformers'

export type AuthorLocale = 'en' | 'fr'
export type AuthorGenerationStage = 'loading' | 'waiting' | 'generating'

export const MAX_AUTHOR_INPUT_TOKENS = 1024
export const AUTHOR_GENERATION_OPTIONS = {
  do_sample: true,
  temperature: 0.7,
  top_p: 0.9,
  max_new_tokens: 128,
  return_dict_in_generate: false,
} as const

// Original examples, not quotations. Plain text is intentional: the shared
// Qwen is a base completion model, not an instruction-tuned chat model.
const AUTHOR_CONTEXT: Record<AuthorLocale, string> = {
  fr: `Trois courtes répliques de comédie, à la manière de Molière. À chaque question, une réponse pleine d'esprit en français théâtral.

Question : Comment saluer un ami ?
Molière : Ah ! mon cher, vous voilà ! Entrez donc : l'amitié ne saurait attendre à la porte comme un créancier.

Question : Que faire lorsqu'il pleut ?
Molière : Ah ! monsieur, laissez le ciel faire son tapage. Prenez un livre : mieux vaut nourrir son esprit que tremper son habit.

Question : Pourquoi partager son repas ?
Molière : Ah ! mon ami, l'avare compte ses bouchées, et l'homme heureux ses convives. Partagez votre pain : vous multiplierez la joie.`,
  en: `A brief comic dialogue in the style of William Shakespeare. Each question receives a short, witty reply in theatrical English.

Question: How should I greet a friend?
Shakespeare: Good friend, thy presence lends the morning light! Come, take my hand; let welcome bloom where lonely silence grew.

Question: What can I do on a rainy day?
Shakespeare: Good friend, let heaven drum upon thy roof. Take up a book, and sail where storms cannot pursue thee.

Question: Why should I share my supper?
Shakespeare: Good friend, a miser eats beside his gold, yet friendship makes a feast of bread. Divide thy loaf, and let thy joy increase.`,
}

export function getAuthorContext(locale: AuthorLocale) {
  return AUTHOR_CONTEXT[locale]
}

export function buildAuthorPrompt(locale: AuthorLocale, prompt: string) {
  if (!prompt.trim()) throw new Error('empty-prompt')
  const question = locale === 'fr' ? 'Question :' : 'Question:'
  const answer = locale === 'fr' ? 'Molière :' : 'Shakespeare:'
  return `${getAuthorContext(locale)}\n\n${question} ${prompt.trim()}\n${answer}`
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

export type AuthorRequest = {
  locale: AuthorLocale
  prompt: string
  signal: AbortSignal
  onText: (text: string) => void
  onStage?: (stage: AuthorGenerationStage) => void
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
  return async function generateAuthorReply({ locale, prompt, signal, onText, onStage }: AuthorRequest) {
    signal.throwIfAborted()
    const context = buildAuthorPrompt(locale, prompt)
    onStage?.('loading')
    let tokenizer: TokenizerLike
    try {
      tokenizer = await services.loadTokenizer()
    } catch {
      signal.throwIfAborted()
      throw new Error('load-failed')
    }
    signal.throwIfAborted()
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
            tokens.push(...chunk)
            decoded = tokenizer.decode(tokens, { skip_special_tokens: true, clean_up_tokenization_spaces: false })
            publish()
          },
          callback_function: () => {},
        })
        onStage?.('generating')
        await resources.model.generate({
          ...inputs,
          ...AUTHOR_GENERATION_OPTIONS,
          streamer,
          stopping_criteria: criteria,
        })
        signal.throwIfAborted()
        publish(true)
        if (!reply) throw new Error('empty-reply')
        return reply
      } finally {
        signal.removeEventListener('abort', interrupt)
      }
    }, signal)
  }
}
