type RuleConfigs = {
  archiveName: { filename: string }
  requiredFilename: { filename: string }
  requiredExtension: { extension: string }
  minCount: { extension: string; count: number }
  maxCount: { extension: string; count: number }
  maxArchiveSize: { bytes: number }
  forbiddenExtension: { extension: string }
  requiredFolder: { path: string }
  emptyFiles: Record<string, never>
  duplicateFiles: Record<string, never>
}

export type RuleKind = keyof RuleConfigs
export type Severity = 'error' | 'warning'
export type RuleSource = 'manual' | 'sample' | 'pdf'

export interface PdfSource {
  filename: string
  page: number
  method?: 'ai' | 'pattern' | 'manual'
}

type RuleSpec = {
  [Kind in RuleKind]: { kind: Kind; config: RuleConfigs[Kind] }
}[RuleKind]

export type Rule = RuleSpec & {
  id: string
  label: string
  severity: Severity
  source: RuleSource
  pdfSource?: PdfSource
}

export interface RuleDraft {
  kind: RuleKind
  severity: Severity
  value: string
  limit: string
}

export const ruleLabels: Record<RuleKind, string> = {
  archiveName: 'Exact archive filename',
  requiredFilename: 'Required filename',
  requiredExtension: 'Required file extension',
  minCount: 'Minimum file count',
  maxCount: 'Maximum file count',
  maxArchiveSize: 'Maximum archive size',
  forbiddenExtension: 'Forbidden extension',
  requiredFolder: 'Required folder',
  emptyFiles: 'Empty file detection',
  duplicateFiles: 'Duplicate file detection',
}

export const ruleKinds = Object.keys(ruleLabels) as RuleKind[]
export const bytesPerMb = 1_000_000
export const emptyDraft: RuleDraft = { kind: 'archiveName', severity: 'error', value: '', limit: '' }

type DraftErrors = Partial<Record<'value' | 'limit', string>>
type ParseResult = { rule: Rule; errors?: never } | { rule?: never; errors: DraftErrors }

const invalidPathCharacter = /[<>:"/\\|?*\u0000-\u001f\u007f]/u

function isBasename(value: string) {
  return value.length > 0 && !invalidPathCharacter.test(value) && !/[. ]$/u.test(value)
}

function parseExtension(value: string) {
  return /^\.?[a-zA-Z0-9][a-zA-Z0-9_+-]{0,15}$/u.test(value)
    ? `.${value.replace(/^\./u, '').toLowerCase()}`
    : null
}

export function formatMb(bytes: number) {
  const whole = Math.floor(bytes / bytesPerMb)
  const fraction = String(bytes % bytesPerMb).padStart(6, '0').replace(/0+$/u, '')
  return fraction ? `${whole}.${fraction}` : String(whole)
}

export function parseRule(draft: RuleDraft, id: string, source: RuleSource = 'manual'): ParseResult {
  const value = draft.value.trim().normalize('NFC')
  const base = { id, severity: draft.severity, source, label: ruleLabels[draft.kind] }

  switch (draft.kind) {
    case 'archiveName':
    case 'requiredFilename':
      if (!isBasename(value)) return { errors: { value: 'Enter a filename without any folder separators or invalid characters.' } }
      if (draft.kind === 'archiveName' && (value.length <= 4 || !value.toLowerCase().endsWith('.zip'))) {
        return { errors: { value: 'Enter a ZIP filename ending in .zip.' } }
      }
      return { rule: { ...base, kind: draft.kind, config: { filename: value } } }
    case 'requiredFolder':
      if (!value.split('/').every((part) => part === part.trim() && isBasename(part))) {
        return { errors: { value: 'Enter a folder path relative to the ZIP root, such as src or project/src.' } }
      }
      return { rule: { ...base, kind: draft.kind, config: { path: value } } }
    case 'requiredExtension':
    case 'forbiddenExtension': {
      const extension = parseExtension(value)
      return extension
        ? { rule: { ...base, kind: draft.kind, config: { extension } } }
        : { errors: { value: 'Enter a single file extension, such as .cpp.' } }
    }
    case 'minCount':
    case 'maxCount': {
      const extension = parseExtension(value)
      const limit = draft.limit.trim()
      const count = Number(limit)
      const errors: DraftErrors = {}
      if (!extension) errors.value = 'Enter a single file extension, such as .cpp.'
      if (!/^\d+$/u.test(limit) || !Number.isSafeInteger(count)) errors.limit = 'Enter a whole number of files, zero or higher.'
      if (!extension || errors.limit) return { errors }
      return { rule: { ...base, kind: draft.kind, config: { extension, count } } }
    }
    case 'maxArchiveSize': {
      const size = /^(\d+)(?:\.(\d{1,6}))?$/u.exec(value)
      const bytes = size ? Number(size[1]) * bytesPerMb + Number((size[2] ?? '').padEnd(6, '0')) : 0
      if (!Number.isSafeInteger(bytes) || bytes <= 0) {
        return { errors: { value: 'Enter a positive size in MB with up to six decimal places.' } }
      }
      return { rule: { ...base, kind: draft.kind, config: { bytes } } }
    }
    case 'emptyFiles':
    case 'duplicateFiles':
      return { rule: { ...base, kind: draft.kind, config: {} } }
  }
}

export function draftFromRule(rule: Rule): RuleDraft {
  const draft = { ...emptyDraft, kind: rule.kind, severity: rule.severity }
  switch (rule.kind) {
    case 'archiveName':
    case 'requiredFilename':
      return { ...draft, value: rule.config.filename }
    case 'requiredExtension':
    case 'forbiddenExtension':
      return { ...draft, value: rule.config.extension }
    case 'minCount':
    case 'maxCount':
      return { ...draft, value: rule.config.extension, limit: String(rule.config.count) }
    case 'maxArchiveSize':
      return { ...draft, value: formatMb(rule.config.bytes) }
    case 'requiredFolder':
      return { ...draft, value: rule.config.path }
    case 'emptyFiles':
    case 'duplicateFiles':
      return draft
  }
}

export function describeRule(rule: Rule): string {
  switch (rule.kind) {
    case 'archiveName':
    case 'requiredFilename':
      return rule.config.filename
    case 'requiredExtension':
    case 'forbiddenExtension':
      return rule.config.extension
    case 'minCount':
      return `At least ${rule.config.count} ${rule.config.extension} ${rule.config.count === 1 ? 'file' : 'files'}`
    case 'maxCount':
      return `At most ${rule.config.count} ${rule.config.extension} ${rule.config.count === 1 ? 'file' : 'files'}`
    case 'maxArchiveSize':
      return `${formatMb(rule.config.bytes)} MB`
    case 'requiredFolder':
      return rule.config.path
    case 'emptyFiles':
      return 'Flag zero-byte files'
    case 'duplicateFiles':
      return 'Flag files with identical contents'
  }
}

export function ruleSetIssue(rules: readonly Rule[]): string | undefined {
  const identifiers = new Set<string>()
  const signatures = new Set<string>()
  const archiveNames = new Set<string>()
  const bounds = new Map<string, { min: number; max: number; requiredNames: number; forbidden: boolean }>()

  for (const rule of rules) {
    const draft = draftFromRule(rule)
    const signature = JSON.stringify([rule.kind, draft.value.toLowerCase(), draft.limit])
    if (identifiers.has(rule.id)) return 'Each requirement must have a unique identifier.'
    if (signatures.has(signature)) return 'This requirement is already in the list.'
    identifiers.add(rule.id)
    signatures.add(signature)

    if (rule.kind === 'archiveName') archiveNames.add(rule.config.filename.toLowerCase())

    let extension: string | undefined
    if (rule.kind === 'requiredFilename') {
      const suffix = rule.config.filename.lastIndexOf('.')
      if (suffix > 0) extension = rule.config.filename.slice(suffix).toLowerCase()
    } else if ('extension' in rule.config) {
      extension = rule.config.extension
    }
    if (!extension) continue

    const range = bounds.get(extension) ?? { min: 0, max: Infinity, requiredNames: 0, forbidden: false }
    if (rule.kind === 'requiredFilename') range.requiredNames += 1
    if (rule.kind === 'minCount') range.min = Math.max(range.min, rule.config.count)
    if (rule.kind === 'maxCount') range.max = Math.min(range.max, rule.config.count)
    if (rule.kind === 'requiredExtension') range.min = Math.max(range.min, 1)
    if (rule.kind === 'forbiddenExtension') range.forbidden = true
    bounds.set(extension, range)
  }

  if (archiveNames.size > 1) return 'A submission cannot have two different exact archive filenames.'
  for (const [extension, range] of bounds) {
    const min = Math.max(range.min, range.requiredNames)
    if (min > 0 && range.forbidden) return `${extension} files cannot be both required and forbidden.`
    if (min > range.max) return `${extension} files require at least ${min}, but the maximum is ${range.max}.`
  }
}
