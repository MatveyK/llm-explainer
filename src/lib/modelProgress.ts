import type { ProgressInfo } from '@huggingface/transformers'

export type DownloadProgress = {
  loaded: number
  total: number
  downloading: boolean
  unknownSize: boolean
}

export const emptyProgress: DownloadProgress = { loaded: 0, total: 0, downloading: false, unknownSize: false }
export type ReportProgress = (progress: DownloadProgress) => void

export function sumProgress(parts: Iterable<DownloadProgress>): DownloadProgress {
  const sum = { ...emptyProgress }
  for (const part of parts) {
    sum.loaded += part.loaded
    sum.total += part.total
    sum.downloading ||= part.downloading
    sum.unknownSize ||= part.unknownSize
  }
  return sum
}

export function trackModelFiles(report: ReportProgress): (event: ProgressInfo) => void {
  const files = new Map<string, DownloadProgress>()
  let lastUpdate = -Infinity

  return (event) => {
    if (event.status === 'progress_total') {
      // The library can discover weight sizes before the first file starts.
      // Individual progress events below update these same entries.
      for (const [file, { loaded, total }] of Object.entries(event.files)) {
        const key = event.name + '/' + file
        if (!files.has(key) && total > 0) {
          files.set(key, { loaded, total, downloading: loaded < total, unknownSize: false })
        }
      }
      return
    }
    // Optional files can emit "initiate" without ever being downloaded.
    if (event.status === 'ready' || event.status === 'initiate') return

    const key = event.name + '/' + event.file
    const previous = files.get(key) ?? emptyProgress
    if (event.status === 'download') {
      files.set(key, { ...previous, downloading: true, unknownSize: previous.total === 0 })
    } else if (event.status === 'progress') {
      // Without a content length Transformers.js grows its buffer every chunk
      // and reports total === loaded. Only "done" confirms the final size.
      const knownSize = event.total > event.loaded ||
        (previous.total > 0 && previous.total === event.total && !previous.unknownSize)
      files.set(key, { loaded: event.loaded, total: event.total, downloading: true, unknownSize: !knownSize })
      const sizeChanged = previous.unknownSize === knownSize || (knownSize && previous.total !== event.total)
      if (previous.downloading && !sizeChanged && performance.now() - lastUpdate < 100) return
    } else {
      const size = previous.loaded || previous.total
      files.set(key, { loaded: size, total: size, downloading: false, unknownSize: false })
    }
    lastUpdate = performance.now()
    report(sumProgress(files.values()))
  }
}
