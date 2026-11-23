// Grade an anonymous sheet before joining scores back to the model and context.
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

import { buildAuthorMessages } from '../src/lib/authorGeneration.ts'

const root = process.env.BENCH_RESULTS || '.cache/demo-benchmark'
const sheet = join(root, 'grades.jsonl')
async function lines(file) {
  const data = await readFile(file, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
    return ''
  })
  return data.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
}

function average(values) {
  const numbers = values.filter(Number.isFinite)
  return numbers.length ? +(numbers.reduce((sum, value) => sum + value, 0) / numbers.length).toFixed(2) : null
}
function p90(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  return sorted.length ? Math.round(sorted[Math.ceil(sorted.length * 0.9) - 1]) : null
}

const grades = new Map((await lines(sheet)).map(row => [row.code, row]))
const records = []
for (const model of await readdir(root, { withFileTypes: true })) {
  if (!model.isDirectory()) continue
  for (const revision of await readdir(join(root, model.name))) {
    for (const demo of ['wheel', 'author', 'lesson']) {
      let warmed = false
      for (const row of await lines(join(root, model.name, revision, demo + '.jsonl'))) {
        const record = { model: model.name, revision, demo, ...row }
        if (row.kind === 'load') warmed = false
        if (row.kind === 'wheel' || row.kind === 'author') {
          record.warm = warmed
          warmed = true
        }
        if (row.kind === 'author' && !record.messages) {
          record.messages = buildAuthorMessages(row.locale, row.prompt, row.strategy)
        }
        records.push(record)
        if (row.kind !== 'author' && !(row.kind === 'wheel' && [0, 3].includes(row.step))) continue
        const code = createHash('sha256').update([model.name, revision, row.id, row.text ?? ''].join('|')).digest('hex').slice(0, 12)
        if (!grades.has(code)) {
          grades.set(code, demo === 'wheel'
            ? { code, locale: row.locale, input: row.input, choices: row.options.map(o => o.token), natural: null }
            : { code, locale: row.locale, input: row.prompt, reply: row.text ?? '', voice: null, fluent: null, relevant: null, copied: null, wrongLanguage: null })
        }
        const { input, choices, reply, locale, ...score } = grades.get(code)
        record.grade = score
      }
    }
  }
}

function jsonl(rows) {
  return rows.map(row => JSON.stringify(row)).join('\n') + '\n'
}

const command = process.argv[2]
if (command === 'prepare') {
  const rows = [...grades.values()].sort((a, b) => a.code.localeCompare(b.code))
  await writeFile(sheet, jsonl(rows))
  console.log(sheet, rows.length, 'blind review items')
} else if (command === 'export') {
  const file = process.argv[3]
  if (!file) throw Error('Specify a JSONL filename for the reviewed results')
  await writeFile(file, jsonl(records))
  console.log(file, records.length, 'records')
} else if (command === 'summary') {
  const data = records.filter(row => row.kind === 'wheel' || row.kind === 'author')
  const groups = Map.groupBy(data, row => [row.model, row.locale, row.kind, row.strategy, row.decoding].filter(Boolean).join('/'))
  for (const [group, rows] of groups) {
    const graded = rows.filter(row => Number.isFinite(row.grade?.natural ?? row.grade?.voice))
    const openings = new Map()
    for (const { text, prompt } of rows) {
      const opening = text?.toLowerCase().match(/[\p{L}’']+/gu)?.slice(0, 3).join(' ')
      if (!opening) continue
      if (!openings.has(opening)) openings.set(opening, new Set())
      openings.get(opening).add(prompt)
    }
    console.log(JSON.stringify({
      group, count: rows.length, graded: graded.length,
      natural: average(graded.map(row => row.grade.natural)),
      naturalOnUnseenPhrases: average(graded.filter(row => Number(row.id.split('/')[2]) >= 3).map(row => row.grade.natural)),
      voice: average(graded.map(row => row.grade.voice)),
      fluent: average(graded.map(row => row.grade.fluent)),
      relevant: average(graded.map(row => row.grade.relevant)),
      copies: graded.filter(row => row.grade.copied).length,
      wrongLanguage: graded.filter(row => row.grade.wrongLanguage).length,
      repeatedOpenings: [...openings].filter(([, prompts]) => prompts.size > 1).map(([opening]) => opening),
      warmP90Ms: p90(rows.filter(row => row.warm).map(row => row.elapsedMs)),
      firstTextEventP90Ms: p90(rows.map(row => row.firstVisibleMs)),
      totalP90Ms: p90(rows.map(row => row.elapsedMs)),
    }))
  }
} else throw Error('Specify prepare, summary or export')
