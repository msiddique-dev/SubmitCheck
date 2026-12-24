import type { ArchiveEntry, ArchiveInspection } from '../archives/archiveApi'
import { describeRule, formatMb } from '../requirements/rules'
import type { Rule } from '../requirements/rules'

export type Outcome = 'passed' | 'required-fix' | 'advisory' | 'unresolved'

export interface RuleResult {
  ruleId: string
  kind: Rule['kind']
  label: string
  severity: Rule['severity']
  outcome: Outcome
  expected: string
  actual: string
  explanation: string
  correction?: string
  paths: readonly string[]
}

export interface ValidationReport {
  archiveName: string
  results: readonly RuleResult[]
  counts: Record<Outcome, number>
  status: Outcome
}

const normalize = (value: string) => value.normalize('NFC').toLowerCase()
const extensionKey = (value: string) => '.' + normalize(value).replace(/^\./, '')
const validSize = (value: number) => Number.isSafeInteger(value) && value >= 0
const fileCount = (count: number) => `${count} ${count === 1 ? 'file' : 'files'}`

function indexEntries(archive: ArchiveInspection) {
  if (!Array.isArray(archive.entries)) return
  const filenames = new Map<string, string[]>()
  const extensions = new Map<string, string[]>()
  const folders = new Map<string, string>()
  const paths = new Set<string>()
  const files: ArchiveEntry[] = []

  function add(map: Map<string, string[]>, key: string, path: string) {
    const matches = map.get(key)
    if (matches) matches.push(path)
    else map.set(key, [path])
  }

  for (const entry of archive.entries) {
    if (!entry || !entry.path || typeof entry.path !== 'string' || typeof entry.isDirectory !== 'boolean') return
    const key = normalize(entry.path)
    if (paths.has(key)) return
    paths.add(key)
    if (entry.isDirectory) {
      folders.set(key, entry.path)
      continue
    }
    if (!entry.filename || typeof entry.filename !== 'string' ||
        (entry.extension !== null && (typeof entry.extension !== 'string' || !entry.extension))) return
    files.push(entry)
    add(filenames, normalize(entry.filename), entry.path)
    if (entry.extension) add(extensions, extensionKey(entry.extension), entry.path)
  }
  if (files.length !== archive.fileCount || folders.size !== archive.folderCount) return
  return { files, filenames, extensions, folders }
}

function duplicatePaths(files: readonly ArchiveEntry[], groups: ArchiveInspection['duplicateGroups']) {
  if (!Array.isArray(groups)) return
  const expected = new Map<string, string>()
  for (const file of files) {
    if (file.duplicateGroupId === null) continue
    if (typeof file.duplicateGroupId !== 'string' || !file.duplicateGroupId) return
    expected.set(file.path, file.duplicateGroupId)
  }
  const groupIds = new Set<string>()
  const paths = new Set<string>()
  for (const group of groups) {
    if (!group || typeof group.id !== 'string' || !group.id || groupIds.has(group.id) ||
        !Array.isArray(group.paths) || group.paths.length < 2) return
    groupIds.add(group.id)
    for (const path of group.paths) {
      if (expected.get(path) !== group.id || paths.has(path)) return
      paths.add(path)
    }
  }
  if (paths.size === expected.size) return [...paths]
}

function evaluateRule(rule: Rule, archive: ArchiveInspection, index: ReturnType<typeof indexEntries>,
  empty: readonly string[] | undefined, duplicates: readonly string[] | undefined): RuleResult {
  const identity = { ruleId: rule.id, kind: rule.kind, label: rule.label, severity: rule.severity }

  function check(passed: boolean, expected: string, actual: string, explanations: [string, string], correction: string,
    paths: readonly string[] = []): RuleResult {
    const outcome = passed ? 'passed' : rule.severity === 'error' ? 'required-fix' : 'advisory'
    return { ...identity, outcome, expected, actual, explanation: explanations[passed ? 0 : 1], paths,
      ...(passed ? {} : { correction }) }
  }

  function unresolved(explanation: string, correction = 'Inspect the ZIP again and rerun validation.',
    expected = describeRule(rule) ?? 'A supported rule and complete inspection metadata'): RuleResult {
    return { ...identity, outcome: 'unresolved', expected, actual: 'Unavailable', explanation, correction, paths: [] }
  }

  switch (rule.kind) {
    case 'archiveName': {
      const expected = rule.config.filename
      if (typeof archive.archiveName !== 'string' || !archive.archiveName) return unresolved('The inspection did not identify the ZIP filename.')
      return check(normalize(archive.archiveName) === normalize(expected), expected, archive.archiveName,
        ['The ZIP filename matches.', 'The ZIP filename differs from the requirement.'], `Rename the ZIP to ${expected} and inspect it again.`)
    }
    case 'maxArchiveSize': {
      const limit = rule.config.bytes
      if (!validSize(archive.archiveSizeBytes)) return unresolved('The compressed ZIP size is missing from the inspection.')
      return check(archive.archiveSizeBytes <= limit, `At most ${formatMb(limit)} MB`, `${formatMb(archive.archiveSizeBytes)} MB`,
        ['The compressed ZIP is within the size limit.', 'The compressed ZIP exceeds the assignment size limit.'],
        `Rebuild the ZIP at ${formatMb(limit)} MB or less while keeping the required files.`)
    }
    case 'requiredFilename': {
      if (!index) return unresolved('The inspected file list is incomplete or inconsistent.')
      const filename = rule.config.filename
      const matches = index.filenames.get(normalize(filename)) ?? []
      return check(matches.length > 0, filename, matches.length ? `${fileCount(matches.length)} found` : 'No matching file',
        ['A file with the required basename is present.', 'No regular file has the required basename.'], `Add ${filename} to the ZIP.`, matches)
    }
    case 'requiredFolder': {
      if (!index) return unresolved('The inspected folder list is incomplete or inconsistent.')
      const folder = rule.config.path
      const match = index.folders.get(normalize(folder))
      return check(Boolean(match), folder, match ?? 'Folder missing',
        ['The required folder is present.', 'The required folder is missing at this path.'], `Place the required folder at ${folder}/ in the ZIP.`, match ? [match] : [])
    }
    case 'requiredExtension':
    case 'forbiddenExtension':
    case 'minCount':
    case 'maxCount': {
      if (!index) return unresolved('The inspected file list is incomplete or inconsistent.')
      const extension = extensionKey(rule.config.extension)
      const paths = index.extensions.get(extension) ?? []
      const actual = `${fileCount(paths.length)} found`
      switch (rule.kind) {
        case 'requiredExtension':
          return check(paths.length > 0, `At least one ${extension} file`, actual,
            ['The required extension is present.', 'No files have the required extension.'], `Add a ${extension} file to the ZIP.`, paths)
        case 'forbiddenExtension':
          return check(paths.length === 0, `No ${extension} files`, actual,
            ['The forbidden extension is absent.', 'The ZIP contains files with the forbidden extension.'], `Remove the listed ${extension} files from the ZIP.`, paths)
        case 'minCount':
          return check(paths.length >= rule.config.count, `At least ${rule.config.count} with ${extension}`, actual,
            ['The minimum file count is met.', 'The ZIP contains fewer matching files than required.'],
            `Add ${fileCount(rule.config.count - paths.length)} with the ${extension} extension.`, paths)
        case 'maxCount':
          return check(paths.length <= rule.config.count, `At most ${rule.config.count} with ${extension}`, actual,
            ['The maximum file count is respected.', 'The ZIP contains more matching files than allowed.'],
            `Remove ${fileCount(paths.length - rule.config.count)} with the ${extension} extension.`, paths)
      }
      break
    }
    case 'emptyFiles':
      if (!empty) return unresolved('One or more inspected file sizes are unavailable.')
      return check(empty.length === 0, 'No empty files', fileCount(empty.length),
        ['Every regular file contains data.', 'The listed files contain zero bytes.'], 'Fill in required empty files and remove any empty files you do not need.', empty)
    case 'duplicateFiles': {
      if (!duplicates) return unresolved('Duplicate-content data is missing or inconsistent.')
      const count = archive.duplicateGroups.length
      return check(count === 0, 'No duplicate content groups', `${count} ${count === 1 ? 'group' : 'groups'} across ${fileCount(duplicates.length)}`,
        ['The inspection found no identical file contents.', 'The listed files share identical contents within their inspection groups.'],
        'Review the duplicate groups in Submission and check whether each file is needed for the assignment.', duplicates)
    }
  }

  return unresolved('This requirement type is unsupported.', 'Update or remove the unsupported requirement before relying on this validation.')
}

export function validateArchive(rules: readonly Rule[], archive: ArchiveInspection): ValidationReport {
  const index = indexEntries(archive)
  const empty = index && index.files.every(file => validSize(file.sizeBytes))
    ? index.files.filter(file => file.sizeBytes === 0).map(file => file.path) : undefined
  const duplicates = index && duplicatePaths(index.files, archive.duplicateGroups)
  const counts: ValidationReport['counts'] = { passed: 0, 'required-fix': 0, advisory: 0, unresolved: 0 }
  const results = rules.map(rule => {
    const result = evaluateRule(rule, archive, index, empty, duplicates)
    counts[result.outcome]++
    return result
  })
  const status = counts['required-fix'] ? 'required-fix' : counts.unresolved || !results.length ? 'unresolved' : counts.advisory ? 'advisory' : 'passed'
  return { archiveName: archive.archiveName, results, counts, status }
}
