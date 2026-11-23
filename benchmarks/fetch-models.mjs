// Stage pinned browser artifacts once so cold downloads and cached startup can be measured separately.
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'

import { modelProfiles } from '../src/lib/modelProfiles.ts'

async function fetchModel(key, revision = modelProfiles[key]?.revision) {
  const profile = modelProfiles[key]
  const repo = profile?.repo
  if (!repo) throw Error('Unknown model: ' + key)
  const info = await fetch('https://huggingface.co/api/models/' + repo + '/revision/' + revision)
  if (!info.ok) throw Error('Model metadata: ' + info.status)
  const { sha, siblings } = await info.json()
  const dir = fileURLToPath(new URL('../.cache/demo-benchmark/' + key + '/' + sha + '/', import.meta.url))
  await mkdir(dir + 'onnx', { recursive: true })
  const dtype = profile.dtype
  const graphName = profile.explicitName ?? (dtype === 'q4' ? 'model_q4' : 'model_quantized')
  const graph = 'onnx/' + graphName + '.onnx'
  const files = siblings.map(entry => entry.rfilename).filter(name =>
    ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'special_tokens_map.json', 'chat_template.jinja'].includes(name)
    || name === graph || name.startsWith(graph + '_data'))
  if (!files.includes(graph)) throw Error(repo + ' has no ' + graph)
  const started = performance.now()
  let bytes = 0
  let downloaded = 0
  for (const name of files) {
    const path = dir + name
    if (!await stat(path).catch(() => null)) {
      const response = await fetch('https://huggingface.co/' + repo + '/resolve/' + sha + '/' + name)
      if (!response.ok) throw Error(name + ': ' + response.status)
      await pipeline(response.body, createWriteStream(path + '.part'))
      await rename(path + '.part', path)
      downloaded += (await stat(path)).size
    }
    bytes += (await stat(path)).size
  }
  const previous = await readFile(dir + 'manifest.json', 'utf8').then(JSON.parse).catch(() => null)
  const manifest = { key, repo, revision: sha, dtype, files, bytes,
    coldDownloadMs: bytes === downloaded ? performance.now() - started : previous?.coldDownloadMs ?? null }
  await writeFile(dir + 'manifest.json', JSON.stringify(manifest, null, 2))
  console.log(JSON.stringify(manifest))
}

for (const spec of process.argv.slice(2)) {
  const [key, revision] = spec.split('@')
  try { await fetchModel(key, revision) } catch (error) { console.error(key, error); process.exitCode = 1 }
}
