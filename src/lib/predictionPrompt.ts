export const wheelInstructions = {
  en: 'Write a short, accurate, natural sentence in English.',
  fr: 'Écris une phrase courte, exacte et naturelle en français.',
} as const

export function isWheelEndToken(token: string) {
  return token === '<|im_end|>' || token === '<|endoftext|>'
}

export type PredictionPreset = {
  id: 'cat' | 'quote' | 'capital'
  phrase: string
}

export type PredictionPrompt = {
  locale: string
  presetId: PredictionPreset['id'] | null
  phrase: string
}

export type PredictionPromptAction =
  | { type: 'select'; preset: PredictionPreset; locale: string }
  | { type: 'edit'; phrase: string }
  | { type: 'append'; token: string }
  | { type: 'localize'; presets: readonly PredictionPreset[]; locale: string }

export function createPredictionPrompt(preset: PredictionPreset, locale: string): PredictionPrompt {
  return { locale, presetId: preset.id, phrase: preset.phrase }
}

export function predictionPromptReducer(
  prompt: PredictionPrompt,
  action: PredictionPromptAction,
): PredictionPrompt {
  switch (action.type) {
    case 'select':
      return createPredictionPrompt(action.preset, action.locale)
    case 'edit':
      return { locale: prompt.locale, presetId: null, phrase: action.phrase }
    case 'append':
      return { ...prompt, phrase: prompt.phrase + action.token }
    case 'localize': {
      if (prompt.locale === action.locale) return prompt
      const preset = action.presets.find(({ id }) => id === prompt.presetId)
      return preset
        ? createPredictionPrompt(preset, action.locale)
        : { ...prompt, locale: action.locale }
    }
  }
}
