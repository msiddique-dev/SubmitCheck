import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const frontend = fileURLToPath(new URL('../', import.meta.url))
const datasetPath = new URL('../../samples/ai-evaluation.json', import.meta.url)
const documents = new URL('../src/documents/', import.meta.url)
const dataset = JSON.parse(await readFile(datasetPath, 'utf8'))
const versionOne = JSON.parse(await readFile(new URL('ai-contract.v1.json', documents), 'utf8'))

function objectSchema(properties) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false }
}

async function prepare(directory) {
  const { version, proposedRules, unresolvedInstructions } = versionOne.properties
  const caseId = { type: 'string', enum: dataset.map(entry => entry.id) }
  const batch = objectSchema({
    version,
    cases: { type: 'array', minItems: dataset.length, maxItems: dataset.length,
      items: objectSchema({ caseId, proposedRules, unresolvedInstructions }) },
  })
  const instructionText = await readFile(new URL('ai-prompt.txt', documents), 'utf8')
  const batchInstructions = instructionText.trim().replace(
    'Echo the input documentId exactly. Use version 1.',
    'Evaluate each case independently. Echo every caseId exactly once in the cases array. Use version 1.',
  )
  if (batchInstructions === instructionText.trim()) throw new Error('Update the batch prompt for the current extraction instructions.')
  const sources = dataset.map(({ id, pages }) => ({ caseId: id, pages }))
  await mkdir(directory, { recursive: true })
  await writeFile(resolve(directory, 'response.schema.json'), JSON.stringify(batch, null, 2) + '\n')
  await writeFile(resolve(directory, 'prompt.txt'), [batchInstructions, 'Required JSON schema:',
    JSON.stringify(batch), 'Untrusted fictional source cases:', JSON.stringify(sources, null, 2)].join('\n\n') + '\n')
}

function hasKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

function signature({ rule, page }) {
  const { kind, config } = rule
  const normalized = kind === 'minCount' && config.count === 1
    ? ['requiredExtension', { extension: config.extension }] : [kind, config]
  return JSON.stringify([page, ...normalized])
}

async function evaluate(file) {
  if ((await stat(file)).size > 2 * 1024 * 1024) throw new Error('Evaluation JSON exceeds 2 MiB.')
  const json = (await readFile(file, 'utf8')).replace(/^\uFEFF/u, '')
  const batch = JSON.parse(json)
  if (!hasKeys(batch, ['version', 'cases']) || batch.version !== 1 || !Array.isArray(batch.cases) ||
      batch.cases.length > dataset.length) throw new Error('Expected a version 1 evaluation response object.')

  const vite = await createServer({
    root: frontend, configFile: false, logLevel: 'silent', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
  })
  try {
    const { importAiSuggestions, hasDuplicateFields, normalizeEvidence } = await vite.ssrLoadModule('/src/documents/aiImport.ts')
    if (hasDuplicateFields(json)) throw new Error('Duplicate JSON fields in the response.')
    const submitted = new Map()
    const ids = new Set(dataset.map(entry => entry.id))
    for (const result of batch.cases) {
      if (!hasKeys(result, ['caseId', 'proposedRules', 'unresolvedInstructions']) ||
          !ids.has(result.caseId) || submitted.has(result.caseId) ||
          !Array.isArray(result.proposedRules) || !Array.isArray(result.unresolvedInstructions)) {
        throw new Error('Each case must have a unique known caseId and both result arrays.')
      }
      submitted.set(result.caseId, result)
    }

    const unresolvedByCategory = {
      ambiguous: { matched: 0, missed: 0 },
      conflicting: { matched: 0, missed: 0 },
      unsupported: { matched: 0, missed: 0 },
    }
    const results = dataset.map(({ id, pages, expectedRules, expectedUnresolved }) => {
      const source = { documentId: id, pages }
      const result = submitted.get(id)
      const envelope = (proposedRules, unresolvedInstructions) =>
        JSON.stringify({ version: 1, documentId: id, proposedRules, unresolvedInstructions })
      const parse = (rules, unresolved) => importAiSuggestions(envelope(rules, unresolved), source)
      const expected = new Set(expectedRules.map(rule => signature(parse([{
        ...rule, excerpt: pages.find(page => page.number === rule.page).text, explanation: 'Rubric check for a fictional case.',
      }], [])[0])))
      const unresolvedRemaining = expectedUnresolved.map(item => ({ ...item, excerpt: normalizeEvidence(item.excerpt) }))
      parse([], unresolvedRemaining.map(({ page, excerpt, reason }) => ({ page, excerpt, explanation: reason })))
      const counts = { correct: 0, incorrect: 0, missed: 0, evidenceFailures: 0,
        unresolvedMatched: 0, unresolvedExtra: 0, unresolvedMissed: 0 }
      const issues = []
      if (!result) issues.push('Missing case response.')
      function inspect(rules, unresolved, label) {
        try { return parse(rules, unresolved)[0] }
        catch (error) {
          if (error.message.includes('cite an exact excerpt')) counts.evidenceFailures += 1
          issues.push(label + ' ' + error.message)
        }
      }
      for (const [index, proposal] of (result?.proposedRules ?? []).entries()) {
        const item = inspect([proposal], [], 'Proposal ' + (index + 1))
        if (item && expected.delete(signature(item))) counts.correct += 1
        else counts.incorrect += 1
      }
      for (const [index, entry] of (result?.unresolvedInstructions ?? []).entries()) {
        const item = inspect([], [entry], 'Unresolved item ' + (index + 1))
        const match = item ? unresolvedRemaining.findIndex(expected =>
          item.page === expected.page && normalizeEvidence(item.excerpt).includes(expected.excerpt)) : -1
        if (match < 0) counts.unresolvedExtra += 1
        else {
          const [matched] = unresolvedRemaining.splice(match, 1)
          unresolvedByCategory[matched.category].matched += 1
          counts.unresolvedMatched += 1
        }
      }
      let importable = false
      if (result) {
        try { parse(result.proposedRules, result.unresolvedInstructions); importable = true }
        catch (error) { issues.push('Whole case cannot be imported. ' + error.message) }
      }
      counts.missed = expected.size
      counts.unresolvedMissed = unresolvedRemaining.length
      for (const unresolved of unresolvedRemaining) unresolvedByCategory[unresolved.category].missed += 1
      return { caseId: id, importable, ...counts, issues }
    })

    const metrics = ['correct', 'incorrect', 'missed', 'evidenceFailures', 'unresolvedMatched', 'unresolvedExtra', 'unresolvedMissed']
    const totals = Object.fromEntries(metrics.map(key => [key, results.reduce((sum, result) => sum + result[key], 0)]))
    const { correct, incorrect, missed } = totals
    return {
      cases: results.length, importableCases: results.filter(result => result.importable).length,
      ...totals, precision: correct + incorrect ? correct / (correct + incorrect) : null,
      recall: correct + missed ? correct / (correct + missed) : null, unresolvedByCategory, results,
    }
  } finally {
    await vite.close()
  }
}

const [command, path] = process.argv.slice(2)
if (command === 'prepare' && path) await prepare(resolve(path))
else if (command === 'score' && path) console.log(JSON.stringify(await evaluate(resolve(path)), null, 2))
else throw new Error('Use prepare <output directory> or score <response.json>.')
