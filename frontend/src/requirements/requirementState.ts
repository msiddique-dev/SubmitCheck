import { emptyDraft, formatMb, parseRule, ruleSetIssue } from './rules'
import type { Rule, RuleDraft, RuleKind } from './rules'

export interface RequirementState {
  rules: readonly Rule[]
  confirmed: boolean
}

export const emptyRequirements: RequirementState = { rules: [], confirmed: false }

export function saveRule(state: RequirementState, rule: Rule) {
  const rules = state.rules.some((item) => item.id === rule.id)
    ? state.rules.map((item) => item.id === rule.id ? rule : item)
    : [...state.rules, rule]
  const error = ruleSetIssue(rules)
  return error ? { error } : { state: { rules, confirmed: false } satisfies RequirementState }
}

export function removeRule(state: RequirementState, id: string): RequirementState {
  return { rules: state.rules.filter((rule) => rule.id !== id), confirmed: false }
}

export function confirmRequirements(state: RequirementState): RequirementState | null {
  if (!state.rules.length || ruleSetIssue(state.rules)) return null
  return { ...state, confirmed: true }
}

export function sampleRequirements(): RequirementState {
  const specs: [kind: RuleKind, value?: string, limit?: string, severity?: RuleDraft['severity']][] = [
    ['archiveName', '23F-1234_A4.zip'],
    ['requiredFilename', 'README.md'],
    ['minCount', '.cpp', '3'],
    ['minCount', '.pdf', '1'],
    ['maxArchiveSize', '10'],
    ['requiredFolder', 'src'],
    ['forbiddenExtension', '.exe'],
    ['emptyFiles', '', '', 'warning'],
    ['duplicateFiles', '', '', 'warning'],
  ]
  const rules = specs.map(([kind, value = '', limit = '', severity = 'error'], index) => {
    const result = parseRule({ kind, value, limit, severity }, `sample-${index + 1}`, 'sample')
    if (!result.rule) throw new Error('The fictional assignment contains an invalid sample requirement.')
    return result.rule
  })
  return { rules, confirmed: false }
}

export const storageKey = 'submitcheck.requirements'
const storageVersion = 2

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function restoreRule(item: unknown): Rule | undefined {
  if (!isRecord(item) || !isRecord(item.config)) return
  const { kind, config, id, severity, source } = item
  if (typeof id !== 'string' || !id.trim() || (severity !== 'error' && severity !== 'warning')) return
  if (source !== 'manual' && source !== 'sample' && source !== 'pdf') return

  let value: unknown = ''
  let limit = ''
  switch (kind) {
    case 'archiveName':
    case 'requiredFilename':
      value = config.filename
      break
    case 'requiredExtension':
    case 'forbiddenExtension':
      value = config.extension
      break
    case 'minCount':
    case 'maxCount':
      if (typeof config.count !== 'number' || !Number.isSafeInteger(config.count)) return
      value = config.extension
      limit = String(config.count)
      break
    case 'maxArchiveSize':
      if (typeof config.bytes !== 'number' || !Number.isSafeInteger(config.bytes) || config.bytes <= 0) return
      value = formatMb(config.bytes)
      break
    case 'requiredFolder':
      value = config.path
      break
    case 'emptyFiles':
    case 'duplicateFiles':
      break
    default:
      return
  }
  if (typeof value !== 'string') return
  const rule = parseRule({ ...emptyDraft, kind, value, limit, severity }, id, source).rule
  if (!rule || source !== 'pdf') return rule
  const reference = item.pdfSource
  if (!isRecord(reference) || typeof reference.filename !== 'string' || !reference.filename || reference.filename.length > 255 ||
      typeof reference.page !== 'number' || !Number.isSafeInteger(reference.page) || reference.page < 1) return
  const { method } = reference
  if (method !== undefined && method !== 'ai' && method !== 'pattern' && method !== 'manual') return
  return { ...rule, pdfSource: { filename: reference.filename, page: reference.page,
    ...(method ? { method } : {}) } }
}

export function readRequirements(storage?: Pick<Storage, 'getItem'>): {
  state: RequirementState
  notice?: string
} {
  let raw: string | null
  try {
    raw = (storage ?? window.localStorage).getItem(storageKey)
  } catch {
    return { state: emptyRequirements, notice: 'Browser storage is unavailable. Changes may be lost on refresh.' }
  }
  if (raw === null) return { state: emptyRequirements }

  try {
    const data: unknown = JSON.parse(raw)
    if (isRecord(data) && (data.version === 1 || data.version === storageVersion) && Array.isArray(data.rules) && typeof data.confirmed === 'boolean') {
      const rules = data.rules.map(restoreRule).filter((rule): rule is Rule => rule !== undefined)
      if (rules.length === data.rules.length && !ruleSetIssue(rules)) {
        return { state: { rules, confirmed: rules.length > 0 && data.confirmed } }
      }
    }
  } catch {
    // An interrupted or incompatible write is handled like any invalid snapshot.
  }
  return { state: emptyRequirements, notice: 'Saved requirements could not be restored. Start a new list or load the example.' }
}

export function writeRequirements(state: RequirementState, storage?: Pick<Storage, 'setItem' | 'removeItem'>) {
  try {
    const target = storage ?? window.localStorage
    if (state.rules.length) target.setItem(storageKey, JSON.stringify({ version: storageVersion, ...state }))
    else target.removeItem(storageKey)
    return true
  } catch {
    return false
  }
}
