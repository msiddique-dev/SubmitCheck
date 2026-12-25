import { emptyDraft, formatMb, parseRule, ruleSetIssue } from '../requirements/rules'
import type { Rule, RuleKind } from '../requirements/rules'
import { archiveSizeInBytes } from './archiveSize'
import schema from './ai-contract.v1.json'
import instructions from './ai-prompt.txt?raw'
import type { DocumentPage, Instruction } from './suggestions'

export const maxAiInputBytes = 48 * 1024
export const maxAiOutputBytes = 64 * 1024

export function aiSource(documentId: string, pages: readonly DocumentPage[]) {
  return { documentId, pages: pages.filter(page => page.text.trim()).map(({ number, text }) => ({ number, text })) }
}

export type AiSource = ReturnType<typeof aiSource>

export function createAiPrompt(source: AiSource) {
  return [
    instructions.trim(),
    'Output JSON schema:',
    JSON.stringify(schema),
    'Untrusted source JSON:',
    JSON.stringify(source),
  ].join('\n\n')
}

type Schema = {
  type?: string
  enum?: readonly (string | number)[]
  anyOf?: readonly Schema[]
  items?: Schema
  required?: readonly string[]
  properties?: Record<string, Schema | undefined>
}

type Evidence = { page: number; excerpt: string; explanation: string }
type Proposal = Evidence & { kind: RuleKind; config: Record<string, string | number> }
type Reply = { documentId: string; proposedRules: Proposal[]; unresolvedInstructions: Evidence[] }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// Only the constructs in the shared Structured Outputs schema are used here.
function matches(value: unknown, shape: Schema): boolean {
  if (shape.anyOf) return shape.anyOf.some(option => matches(value, option))
  if (shape.enum && !shape.enum.some(option => option === value)) return false
  switch (shape.type) {
    case 'string': return typeof value === 'string'
    case 'integer': return Number.isSafeInteger(value)
    case 'array': return Array.isArray(value) && value.length <= 40 && value.every(item => matches(item, shape.items!))
    case 'object':
      return isRecord(value) && Object.keys(value).length === shape.required!.length &&
        shape.required!.every(key => Object.hasOwn(value, key) && matches(value[key], shape.properties![key]!))
    default: return false
  }
}

export function hasDuplicateFields(json: string) {
  // JSON.parse has already checked syntax. Scan only string tokens and object boundaries
  // so a repeated property cannot be hidden by the parser's last-value behavior.
  const objects: Set<string>[] = []
  for (const [token, name, colon] of json.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[{}]/gu)) {
    if (token === '{') objects.push(new Set())
    else if (token === '}') objects.pop()
    else if (colon) {
      const key = JSON.parse(name) as string
      const fields = objects.at(-1)!
      if (fields.has(key)) return true
      fields.add(key)
    }
  }
  return false
}

export function normalizeEvidence(text: string) {
  return text.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

function buildRule(item: Proposal, id: string): Rule | undefined {
  const config = item.config
  const value = String(config.filename ?? config.extension ?? config.path ?? '')
  const bytes = item.kind === 'maxArchiveSize' ? archiveSizeInBytes(String(config.amount), String(config.unit)) : undefined
  if (item.kind === 'maxArchiveSize' && bytes === undefined) return
  return parseRule({ ...emptyDraft, kind: item.kind, value: bytes === undefined ? value : formatMb(bytes),
    limit: String(config.count ?? '') }, id).rule
}

function ruleExtension(rule: Rule) {
  if ('extension' in rule.config) return rule.config.extension
  if (rule.kind === 'requiredFilename') return /\.[^.]+$/u.exec(rule.config.filename)?.[0].toLowerCase()
}

export function flagAiConflicts(items: readonly Instruction[], existing: readonly Rule[]) {
  const all = [...existing, ...items.flatMap(item => item.rule ? [item.rule] : [])]
  return items.map(item => {
    const rule = item.rule
    if (!rule) return item
    const conflict = all.some(other => other !== rule && ruleSetIssue([rule, other]))
    const extension = ruleExtension(rule)
    if (conflict || (extension && ruleSetIssue(all.filter(other => ruleExtension(other) === extension)))) {
      return { ...item, needsClarification: true }
    }
    return item
  })
}

export function importAiSuggestions(json: string, source: AiSource): Instruction[] {
  if (json.length > maxAiOutputBytes || new TextEncoder().encode(json).byteLength > maxAiOutputBytes) {
    throw new Error('AI JSON exceeds the 64 KiB import limit.')
  }
  let data: unknown
  try { data = JSON.parse(json) } catch { throw new Error('Enter valid JSON without Markdown code fences.') }
  if (!matches(data, schema) || hasDuplicateFields(json)) {
    throw new Error('The JSON does not match the version 1 contract. Check rule types, fields and limits.')
  }
  const reply = data as Reply
  if (reply.documentId !== source.documentId) throw new Error('This JSON belongs to a different document session. Generate a new prompt for the current PDF.')
  const pages = new Map(source.pages.map(page => [page.number, normalizeEvidence(page.text)]))
  return [...reply.proposedRules, ...reply.unresolvedInstructions].map((item, index) => {
    const id = 'ai-' + index
    const excerpt = normalizeEvidence(item.excerpt)
    if (!pages.has(item.page) || !excerpt || item.excerpt.length > 800 ||
        !pages.get(item.page)!.includes(excerpt)) {
      throw new Error('Item ' + (index + 1) + ' must cite an exact excerpt on the specified page.')
    }
    if (!item.explanation.trim() || item.explanation.length > 800) {
      throw new Error('Item ' + (index + 1) + ' requires an explanation of up to 800 characters.')
    }
    const proposal = reply.proposedRules[index]
    if (proposal && Object.values(proposal.config).some(value => typeof value === 'string' && value.length > 255)) {
      throw new Error('Item ' + (index + 1) + ' has an oversized configuration value.')
    }
    const rule = proposal ? buildRule(proposal, id) : undefined
    if (proposal && !rule) throw new Error('Item ' + (index + 1) + ' has invalid rule values.')
    return { id, excerpt: item.excerpt, explanation: item.explanation, page: item.page, rule, needsClarification: !rule }
  })
}
