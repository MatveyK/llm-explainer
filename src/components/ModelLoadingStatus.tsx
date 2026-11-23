import { useSyncExternalStore } from 'react'
import { useLingui } from '@lingui/react/macro'
import type { ModelResource } from '../lib/modelResource'

type ModelLoadingStatusProps = {
  resource: Pick<ModelResource<unknown>, 'subscribe' | 'getStatus'>
  tokenizer?: boolean
}

export function ModelLoadingStatus({ resource, tokenizer = false }: ModelLoadingStatusProps) {
  const { t } = useLingui()
  const status = useSyncExternalStore(resource.subscribe, resource.getStatus)
  const message = status === 'loading'
    ? tokenizer
      ? t`Loading the tokenizer in the background...`
      : t`Loading the model in the background...`
    : status === 'failed'
      ? tokenizer
        ? t`The tokenizer could not be loaded. Use the demo button to try again.`
        : t`The model could not be loaded. Use the demo button to try again.`
      : ''

  return message ? <p className="model-loading-status" role="status">{message}</p> : null
}
