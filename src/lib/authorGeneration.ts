import type { ChatMessage, ModelResources, TokenizerLike } from './predictionModel'
import type { PreTrainedTokenizer, Tensor } from '@huggingface/transformers'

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
  // This runtime implements top-k sampling, but not top-p filtering.
  top_k: 20,
  max_new_tokens: 128,
  return_dict_in_generate: false,
} as const

const AUTHOR_CONTEXT: Record<AuthorLocale, string> = {
  fr: `Tu es un dramaturge français inspiré du théâtre comique du XVIIe siècle.
Tu composes des répliques originales, brèves et spirituelles, dans l'esprit de Molière.

Règles :
- Une ou deux phrases courtes maximum.
- Français élégant, théâtral et naturel, avec le vouvoiement, sans archaïsmes artificiels.
- Ironie fine, images amusantes et esprit satirique, adaptés à la demande.
- Réponds directement à la question ou à la demande, en respectant tous les faits fournis.
- Tu n'es pas Molière et tes répliques ne sont pas des citations historiques.
- Varie les tournures et les expressions, sans répéter la même idée.
- Réponds uniquement par la réplique, sans nom de personnage, préambule ni explication sur le style.

Exemples de style (répliques originales, pas des citations) :

Contexte : Un ami arrive avec deux heures de retard.
Demande : Lui reprocher son retard.
Réplique : Ah ! Monsieur, vous avez deux heures de retard ; votre ponctualité aurait-elle pris un autre chemin ?

Contexte : Un homme critique la vanité, mais s'admire dans son miroir.
Demande : Se moquer de son hypocrisie.
Réplique : Il fait grand procès à la vanité, puis court au miroir pour plaider sa propre cause.

Contexte : Un courtisan approuve tous les avis de son maître.
Demande : Railler sa servilité.
Réplique : Ce monsieur a l'esprit si souple qu'il change de raison dès que son maître change d'avis.

Contexte : Une amie promet son aide, puis se dérobe.
Demande : Exprimer sa déception.
Réplique : Ses promesses ont de belles jambes : elles prennent la fuite sitôt qu'on veut les saisir !`,
  en: 'Limit each reply to two or three short sentences. Answer the question directly, only in English, in an imitation inspired by William Shakespeare: theatrical imagery, wit, and recognizable Shakespearean language. Keep the meaning clear to a modern reader. Give only the reply, without a character name or commentary on the style.',
}

export type AuthorStrategy = 'current' | 'brief' | 'two-examples' | 'matched-example'
export type AuthorDecoding = 'current' | 'greedy' | 'low'
function authorProfile(strategy?: string, decoding?: string): { strategy: AuthorStrategy; decoding: AuthorDecoding } {
  return {
    strategy: strategy === 'brief' || strategy === 'two-examples' || strategy === 'matched-example' ? strategy : 'current',
    decoding: decoding === 'greedy' || decoding === 'low' ? decoding : 'current',
  }
}

const preview = import.meta.env?.DEV ? import.meta.env : undefined
export const authorDefaults = {
  fr: authorProfile(preview?.VITE_AUTHOR_FR_STRATEGY, preview?.VITE_AUTHOR_FR_DECODING),
  en: authorProfile(preview?.VITE_AUTHOR_EN_STRATEGY, preview?.VITE_AUTHOR_EN_DECODING),
}

const brief = {
  fr: "Écrivez une réplique originale de comédie dans l’esprit de Molière. Vouvoyez votre interlocuteur. Répondez à sa demande en une ou deux phrases de français naturel. Faites sourire par une image précise ou une pointe d’ironie. Donnez seulement la réplique.",
  en: "Write an original line for a Shakespearean comedy. Answer the speaker in one or two short English sentences, with a vivid image or a witty turn. Give only the spoken reply.",
}

const examples = {
  fr: [
    { match: /qu['’]est-ce|expliqu|défini|à quoi sert/i, question: 'À quoi sert une montre ?', reply: 'À vous dire où court le temps, monsieur, pendant que vous le perdez à me le demander.' },
    { match: /conseil|comment|devrais|refus|encourag/i, question: 'Comment garder un secret ?', reply: 'Confiez-le à votre poche : elle a sur vos amis le grand avantage de se laisser boutonner.' },
    { match: /./, question: 'Mon voisin vante sa modestie.', reply: 'Qu’il la vante un peu moins fort : nous finirions par le croire.' },
  ],
  en: [
    { match: /what is|explain|define|what does/i, question: 'What is a compass?', reply: 'A needle with a faithful heart, that turns to one love though the whole ship reels.' },
    { match: /advice|how|should|declin|encourag/i, question: 'How shall I keep a secret?', reply: 'Give it thy pocket for a bed. A button keeps a better watch than many a friend.' },
    { match: /./, question: 'My neighbour boasts of modesty.', reply: 'His modesty hath hired a trumpet, and the whole street pays to hear it.' },
  ],
}

export function authorContextMessages(locale: AuthorLocale, prompt: string, strategy = authorDefaults[locale].strategy): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: 'system', content: strategy === 'current' ? AUTHOR_CONTEXT[locale] : brief[locale] }]
  const bank = examples[locale]
  const selected = strategy === 'two-examples' ? bank.slice(0, 2) : strategy === 'matched-example'
    ? [bank.find(example => example.match.test(prompt)) ?? bank[2]] : []
  for (const example of selected) {
    messages.push({ role: 'user', content: example.question }, { role: 'assistant', content: example.reply })
  }
  return messages
}

export function getAuthorContext(locale: AuthorLocale, prompt = '', strategy = authorDefaults[locale].strategy) {
  return authorContextMessages(locale, prompt, strategy).map(({ content }) => content).join('\n\n')
}

export function buildAuthorMessages(locale: AuthorLocale, prompt: string, strategy = authorDefaults[locale].strategy): ChatMessage[] {
  if (!prompt.trim()) throw new Error('empty-prompt')
  return [...authorContextMessages(locale, prompt, strategy), { role: 'user', content: prompt.trim() }]
}

export function validateAuthorInputLength(length: number) {
  if (length > MAX_AUTHOR_INPUT_TOKENS) throw new Error('prompt-too-long')
}

const DIALOGUE_MARKERS = [
  '\nQuestion:', '\nQuestion :', '\nMolière:', '\nMolière :',
  '\nShakespeare:', '\nShakespeare :', '\nQ:', '\nQ :',
]

const THINK_OPEN = '<think>'
const THINK_CLOSE = '</think>'
const STREAM_MARKERS = [...DIALOGUE_MARKERS, THINK_OPEN, THINK_CLOSE]

// Hold back partial markers so a streamed "\nQues" never flashes in the reply.
export function filterAuthorReply(decoded: string, final = false) {
  // Some non-thinking Qwen replies still emit a closing tag after stray text.
  const closedAt = decoded.lastIndexOf(THINK_CLOSE)
  const answer = closedAt < 0 ? decoded : decoded.slice(closedAt + THINK_CLOSE.length)
  if (answer.trimStart().startsWith(THINK_OPEN)) return { text: '', done: false }
  const source = `\n${answer.replace(/\r\n/g, '\n')}`
  const positions = DIALOGUE_MARKERS.map((marker) => source.indexOf(marker)).filter((index) => index >= 0)
  if (positions.length) {
    return { text: source.slice(0, Math.min(...positions)).trim(), done: true }
  }
  let held = 0
  if (!final) {
    for (const marker of STREAM_MARKERS) {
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
  strategy?: AuthorStrategy
  decoding?: AuthorDecoding
  signal: AbortSignal
  onText: (text: string) => void
  onStage?: (stage: AuthorGenerationStage) => void
  onMetrics?: (metrics: GenerationMetrics) => void
}

type AuthorServices = {
  loadTokenizer: () => Promise<TokenizerLike>
  loadResources: () => Promise<ModelResources>
  runExclusive: <T>(task: () => Promise<T>, signal?: AbortSignal) => Promise<T>
  loadStreaming: () => Promise<Pick<typeof import('@huggingface/transformers'),
    'TextStreamer' | 'InterruptableStoppingCriteria' | 'StoppingCriteriaList' |
    'LogitsProcessorList' | 'RepetitionPenaltyLogitsProcessor' | 'NoRepeatNGramLogitsProcessor'>>
}

// Dependencies let us exercise cancellation and queue behavior without loading
// weights in tests. The app supplies the already-cached Qwen resources.
export function createAuthorGenerator(services: AuthorServices) {
  return async function generateAuthorReply({ locale, prompt, strategy, decoding = authorDefaults[locale].decoding, signal, onText, onStage, onMetrics }: AuthorRequest) {
    signal.throwIfAborted()
    const messages = buildAuthorMessages(locale, prompt, strategy)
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
    const inputLength = dimensions[dimensions.length - 1] ?? 0
    validateAuthorInputLength(inputLength)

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
      const {
        TextStreamer, InterruptableStoppingCriteria, StoppingCriteriaList,
        LogitsProcessorList, RepetitionPenaltyLogitsProcessor, NoRepeatNGramLogitsProcessor,
      } = await services.loadStreaming()
      signal.throwIfAborted()
      // Penalize only the reply: the question and examples must remain usable.
      // Six-token blocks stop exact phrase loops while allowing shorter reuse.
      const noRepeat = new NoRepeatNGramLogitsProcessor(6)
      class ReplyRepetitionPenalty extends RepetitionPenaltyLogitsProcessor {
        _call(inputIds: bigint[][], logits: Tensor) {
          const replyIds = inputIds.map((ids) => ids.slice(inputLength))
          return noRepeat(replyIds, super._call(replyIds, logits))
        }
      }
      const logitsProcessors = new LogitsProcessorList()
      logitsProcessors.push(new ReplyRepetitionPenalty(1.15))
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
          ...(decoding === 'greedy' ? { do_sample: false, top_k: 1, temperature: 1 } : decoding === 'low' ? { temperature: 0.35 } : {}),
          logits_processor: logitsProcessors,
          streamer,
          stopping_criteria: criteria,
        })
        signal.throwIfAborted()
        publish(true)
        if (!reply) throw new Error('empty-reply')
        onMetrics?.({
          inputTokens: inputLength,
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
