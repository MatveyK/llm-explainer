import { modelProfiles } from './modelProfiles'
import { selectQwenBackend, graphOptions } from './qwenBackend'
import { loadTransformers } from './transformersRuntime'

export async function cacheAuthorModel(selection: string, forceCpu: boolean) {
  // The dev benchmark explicitly uses files already staged on disk.
  if (import.meta.env.DEV && selection.startsWith('/.cache/demo-benchmark/')) return
  if (!globalThis.caches) return
  const { env, AutoConfig, ModelRegistry } = await loadTransformers()
  if (!env.useBrowserCache) return
  const cache = await caches.open(env.cacheKey)
  const profile = modelProfiles[selection]
  const repo = profile?.repo ?? selection
  const revision = profile?.revision ?? 'main'
  const backend = await selectQwenBackend(navigator.gpu, forceCpu)
  const options = graphOptions(backend, profile)
  const config = await AutoConfig.from_pretrained(repo, { revision })
  // Match the worker's explicit external-data override for publisher-named graphs.
  if (options.use_external_data_format) {
    config['transformers.js_config'] = { ...config['transformers.js_config'], use_external_data_format: true }
  }
  const files = await ModelRegistry.get_model_files(repo, { ...options, config })
  const path = env.remotePathTemplate.replace('{model}', repo).replace('{revision}', encodeURIComponent(revision))
  const base = new URL(path, env.remoteHost)
  for (const name of new Set(['tokenizer_config.json', 'tokenizer.json', ...files])) {
    const url = new URL(name, base).href
    if (await cache.match(url)) continue
    const response = await env.fetch(url)
    if (response.status === 404 && name === 'generation_config.json') continue
    if (!response.ok) throw Error(`Model download failed (${response.status}): ${name}`)
    // CacheStorage consumes the stream directly, including multi-GB weights.
    await cache.put(url, response)
  }
}
