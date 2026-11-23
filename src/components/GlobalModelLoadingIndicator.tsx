import { useSyncExternalStore } from 'react'
import { useLingui } from '@lingui/react/macro'
import { modelLoadQueue } from '../lib/modelLoadQueue'
import './GlobalModelLoadingIndicator.css'

export function GlobalModelLoadingIndicator() {
  const { t } = useLingui()
  const active = useSyncExternalStore(modelLoadQueue.subscribe, modelLoadQueue.getActive)
  if (!active) return null
  const labels = {
    prediction: t`Loading the prediction model…`,
    tokenizer: t`Loading the tokenizer…`,
    embedding: t`Loading the embedding model…`,
    'attention-en': t`Loading the English attention model…`,
    'attention-fr': t`Loading the French attention model…`,
    'author-files': t`Downloading the author model files…`,
    author: t`Initializing the author model…`,
  }
  const label = labels[active]

  return (
    <div className="global-model-loading" role="status" title={label}>
      <span className="global-model-loading__spinner" aria-hidden="true" />
      <span className="global-model-loading__label">{label}</span>
    </div>
  )
}
