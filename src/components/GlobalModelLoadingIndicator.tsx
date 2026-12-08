import { useEffect, useState } from 'react'
import { useLingui } from '@lingui/react/macro'
import type { AppLocale } from '../i18n'
import { getAttentionResource } from '../lib/attentionModel'
import { embeddingResource } from '../lib/embeddingModel'
import type { DownloadProgress } from '../lib/modelProgress'
import { observeModelDownloads } from '../lib/modelResource'
import { predictionResource, qwenTokenizerResource } from '../lib/predictionModel'
import './GlobalModelLoadingIndicator.css'

export function GlobalModelLoadingIndicator({ locale }: { locale: AppLocale }) {
  const { t } = useLingui()
  const [progress, setProgress] = useState<DownloadProgress | null>(null)

  useEffect(() => observeModelDownloads(
    [predictionResource, qwenTokenizerResource, embeddingResource, getAttentionResource(locale)],
    setProgress,
  ), [locale])

  if (!progress) return null
  const label = progress.downloading ? t`Downloading models…` : t`Preparing models…`
  const percent = progress.downloading && !progress.unknownSize && progress.total > 0
    ? Math.floor(100 * progress.loaded / progress.total)
    : undefined

  return (
    <div className="global-model-loading">
      <span role="status">{label}</span>
      {percent !== undefined && (
        <span className="global-model-loading__percent" aria-hidden="true">
          {(percent / 100).toLocaleString(locale, { style: 'percent' })}
        </span>
      )}
      <progress aria-label={label} max={100} value={percent} />
    </div>
  )
}
