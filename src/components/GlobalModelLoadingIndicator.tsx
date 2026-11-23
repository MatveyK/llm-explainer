import { useSyncExternalStore } from 'react'
import { useLingui } from '@lingui/react/macro'
import type { AppLocale } from '../i18n'
import { getAttentionResource } from '../lib/attentionModel'
import { embeddingResource } from '../lib/embeddingModel'
import type { ModelResource } from '../lib/modelResource'
import { authorResource, predictionResource, qwenTokenizerResource } from '../lib/predictionModel'
import './GlobalModelLoadingIndicator.css'

function useIsLoading(resource: Pick<ModelResource<unknown>, 'subscribe' | 'getStatus'>) {
  return useSyncExternalStore(resource.subscribe, resource.getStatus) === 'loading'
}

export function GlobalModelLoadingIndicator({ locale }: { locale: AppLocale }) {
  const { t } = useLingui()
  const authorLoading = useIsLoading(authorResource)
  const predictionLoading = useIsLoading(predictionResource)
  const tokenizerLoading = useIsLoading(qwenTokenizerResource)
  const embeddingLoading = useIsLoading(embeddingResource)
  const attentionLoading = useIsLoading(getAttentionResource(locale))

  if (!authorLoading && !predictionLoading && !tokenizerLoading && !embeddingLoading && !attentionLoading) {
    return null
  }

  const label = authorLoading ? t`Loading the author model…` : predictionLoading ? t`Loading the prediction model…` : t`Loading models...`

  return (
    <div className="global-model-loading" role="status" title={label}>
      <span className="global-model-loading__spinner" aria-hidden="true" />
      <span className="global-model-loading__label">{label}</span>
    </div>
  )
}
