import type { AppLocale } from '../i18n'

const swissExample = {
  fr: {
    phrase: 'La capitale de la Suisse est',
    context: 'La Suisse se trouve en Europe, hors de l’Union européenne. Elle compte 26 cantons. Ses langues nationales sont l’allemand, le français, l’italien et le romanche. Sa monnaie est le franc suisse. Berne est la ville fédérale. La capitale de la Suisse est Berne.',
  },
  en: {
    phrase: 'The capital of Switzerland is',
    context: 'Switzerland is in Europe, outside the European Union. It has 26 cantons. Its national languages are German, French, Italian and Romansh. Its currency is the Swiss franc. Bern is the federal city. The capital of Switzerland is Bern.',
  },
} satisfies Record<AppLocale, { phrase: string; context: string }>

type PredictionPrompt = {
  locale: AppLocale
  phrase: string
  edited: boolean
}

type PredictionPromptAction =
  | { type: 'edit'; phrase: string }
  | { type: 'append'; token: string }
  | { type: 'localize'; locale: AppLocale }

export function createPredictionPrompt(locale: AppLocale): PredictionPrompt {
  return { locale, phrase: swissExample[locale].phrase, edited: false }
}

export function predictionPromptReducer(
  prompt: PredictionPrompt,
  action: PredictionPromptAction,
): PredictionPrompt {
  switch (action.type) {
    case 'edit':
      return { ...prompt, phrase: action.phrase, edited: true }
    case 'append':
      return { ...prompt, phrase: prompt.phrase + action.token }
    case 'localize':
      if (prompt.locale === action.locale) return prompt
      return prompt.edited ? { ...prompt, locale: action.locale } : createPredictionPrompt(action.locale)
  }
}

export function getPredictionInput(prompt: PredictionPrompt) {
  if (prompt.edited) return prompt.phrase
  return `${swissExample[prompt.locale].context}\n${prompt.phrase}`
}

export function endsPredictionSentence(token: string) {
  return /[.!?…。！？][”’"'»)}\]]*\s*$/u.test(token)
}
