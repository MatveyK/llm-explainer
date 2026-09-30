import type { PreTrainedTokenizer } from '@huggingface/transformers'

export type DemoTokenizer = Pick<PreTrainedTokenizer, 'encode' | 'decode' | 'tokenize'>

export type DisplayToken = {
  id: number
  text: string
  isPartialCharacter: boolean
}

const TOKENIZER_ID = 'onnx-community/Qwen2.5-0.5B'
const ENCODE_OPTIONS = { add_special_tokens: false }
let tokenizerPromise: Promise<DemoTokenizer> | undefined

// This function is only called by the demo's Start/Retry button.
export function loadDemoTokenizer(): Promise<DemoTokenizer> {
  tokenizerPromise ??= import('@huggingface/transformers')
    .then(({ AutoTokenizer }) => AutoTokenizer.from_pretrained(TOKENIZER_ID))
    .catch((error: unknown) => {
      tokenizerPromise = undefined
      throw error
    })

  return tokenizerPromise
}

export function tokenizeForDisplay(text: string, tokenizer: DemoTokenizer): DisplayToken[] {
  if (text === '') return []

  const ids = tokenizer.encode(text, ENCODE_OPTIONS)
  let rawTokens: string[] | undefined

  return ids.map((id, index) => {
    const decoded = tokenizer.decode([id], {
      clean_up_tokenization_spaces: false,
      skip_special_tokens: false,
    })
    let isPartialCharacter = false

    if (decoded.includes('\uFFFD')) {
      // Incomplete UTF-8 bytes decode as U+FFFD. A literal U+FFFD in the input
      // round-trips to the same ID and should still be displayed as text.
      const roundTrip = tokenizer.encode(decoded, ENCODE_OPTIONS)
      isPartialCharacter = roundTrip.length !== 1 || roundTrip[0] !== id
    }

    if (isPartialCharacter) {
      rawTokens ??= tokenizer.tokenize(text, ENCODE_OPTIONS)
    }

    return {
      id,
      text: isPartialCharacter ? rawTokens![index] : decoded,
      isPartialCharacter,
    }
  })
}

export function showWhitespace(text: string) {
  return text.replace(/ /g, '·').replace(/\t/g, '⇥').replace(/\r/g, '␍').replace(/\n/g, '↵')
}
