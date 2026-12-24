import { expect, test } from 'vitest'
import type { ArchiveEntry, ArchiveInspection } from '../archives/archiveApi'
import { sampleRequirements } from '../requirements/requirementState'
import { emptyDraft, parseRule } from '../requirements/rules'
import type { Rule, RuleKind, Severity } from '../requirements/rules'
import { validateArchive } from './engine'

function rule(kind: RuleKind, value = '', limit = '', severity: Severity = 'error', id: string = kind) {
  const parsed = parseRule({ ...emptyDraft, kind, value, limit, severity }, id)
  if (!parsed.rule) throw new Error(`Invalid test rule: ${kind}`)
  return parsed.rule
}

function entry(path: string, properties: Partial<ArchiveEntry> = {}): ArchiveEntry {
  const filename = path.split('/').at(-1)!
  const dot = filename.lastIndexOf('.')
  return {
    path, filename, extension: dot > 0 ? filename.slice(dot) : null, isDirectory: false,
    sizeBytes: 8, isEmpty: false, isNestedArchive: false, duplicateGroupId: null, ...properties,
  }
}

function inspection(entries: ArchiveEntry[], properties: Partial<ArchiveInspection> = {}): ArchiveInspection {
  return {
    archiveName: '23F-1234_A4.zip', archiveSizeBytes: 25_000, expandedBytes: 25_000,
    fileCount: entries.filter(file => !file.isDirectory).length, folderCount: entries.filter(file => file.isDirectory).length,
    extensions: [], entries, emptyFiles: [], duplicateGroups: [], warnings: [], ...properties,
  }
}

function check(item: Rule, archive: ArchiveInspection) {
  return validateArchive([item], archive).results[0]
}

test('matches an exact archive basename case-insensitively and rejects a similar name', () => {
  const checkName = rule('archiveName', '23f-1234_a4.ZIP')
  expect(check(checkName, inspection([])).outcome).toBe('passed')
  const result = check(checkName, inspection([], { archiveName: '23F-1234_A4-final.zip' }))
  expect(result).toMatchObject({ ruleId: 'archiveName', outcome: 'required-fix', actual: '23F-1234_A4-final.zip' })
  expect(result.correction).toContain('Rename the ZIP')
})

test('matches an NFC-normalized basename anywhere without matching directories or near names', () => {
  const item = rule('requiredFilename', 'Résumé.PDF')
  const matches = inspection([entry('data/docs/re\u0301sume\u0301.pdf'), entry('Résumé.PDF', { isDirectory: true })])
  expect(check(item, matches)).toMatchObject({ outcome: 'passed', paths: ['data/docs/re\u0301sume\u0301.pdf'] })
  const similar = inspection([entry('Résumé.PDF', { isDirectory: true }), entry('Résumé.pdf.bak')])
  expect(check(item, similar)).toMatchObject({ outcome: 'required-fix', paths: [] })
})

test('requires the final extension and excludes extensionless and directory entries', () => {
  const item = rule('requiredExtension', 'PDF')
  const nonmatches = [entry('.pdf'), entry('report.pdf.bak'), entry('folder.PDF', { isDirectory: true }), entry('README')]
  expect(check(item, inspection(nonmatches)).outcome).toBe('required-fix')
  expect(check(item, inspection([...nonmatches, entry('final.report.PDF')]))).toMatchObject({
    outcome: 'passed', paths: ['final.report.PDF'],
  })
})

test('honors inclusive minimum and maximum counts across folders and a zero limit', () => {
  const twoFiles = inspection([entry('src/a.CPP'), entry('src/nested/b.cpp'), entry('sample.cpp', { isDirectory: true })])
  expect(check(rule('minCount', 'cpp', '2'), twoFiles).outcome).toBe('passed')
  expect(check(rule('minCount', '.cpp', '3'), twoFiles)).toMatchObject({ outcome: 'required-fix', actual: '2 files found' })
  expect(check(rule('maxCount', '.CPP', '2'), twoFiles).outcome).toBe('passed')
  expect(check(rule('maxCount', 'cpp', '1'), twoFiles)).toMatchObject({ outcome: 'required-fix', paths: ['src/a.CPP', 'src/nested/b.cpp'] })
  expect(check(rule('minCount', '.pdf', '0'), twoFiles).outcome).toBe('passed')
  expect(check(rule('maxCount', '.pdf', '0'), twoFiles).outcome).toBe('passed')
  expect(check(rule('maxCount', '.cpp', '0'), twoFiles).outcome).toBe('required-fix')
})

test('checks the exact decimal byte limit using the compressed archive size', () => {
  const item = rule('maxArchiveSize', '10')
  expect(check(item, inspection([], { archiveSizeBytes: 10_000_000, expandedBytes: 29_000_000 })).outcome).toBe('passed')
  expect(check(item, inspection([], { archiveSizeBytes: 10_000_001 })).outcome).toBe('required-fix')
  expect(check(item, inspection([], { archiveSizeBytes: Number.NaN })).outcome).toBe('unresolved')
  expect(check(rule('maxArchiveSize', '0.000001'), inspection([], { archiveSizeBytes: 2 })).outcome).toBe('required-fix')
})

test('groups all forbidden files into a single failure while excluding folders', () => {
  const item = rule('forbiddenExtension', '.exe')
  const folder = entry('safe.EXE', { isDirectory: true })
  expect(check(item, inspection([folder])).outcome).toBe('passed')
  const report = validateArchive([item], inspection([folder, entry('src/a.exe'), entry('tools/b.EXE')]))
  expect(report.counts['required-fix']).toBe(1)
  expect(report.results[0].paths).toEqual(['src/a.exe', 'tools/b.EXE'])
})

test('matches a complete root-relative folder path using explicit and inferred directory rows', () => {
  const item = rule('requiredFolder', 'src/nested')
  const explicit = entry('SRC/Nested', { isDirectory: true, sizeBytes: 0 })
  expect(check(item, inspection([explicit])).outcome).toBe('passed')
  expect(check(item, inspection([explicit, entry('SRC/Nested/a.txt')])).paths).toEqual(['SRC/Nested'])
  const similar = inspection([entry('src/nested'), entry('other/nested', { isDirectory: true })])
  expect(check(item, similar).outcome).toBe('required-fix')
})

test('reports empty files as one advisory and never counts directory records as empty', () => {
  const item = rule('emptyFiles', '', '', 'warning')
  const folder = entry('src', { isDirectory: true, sizeBytes: 0 })
  expect(check(item, inspection([folder])).outcome).toBe('passed')
  expect(check(item, inspection([folder, entry('src/a', { sizeBytes: 0 }), entry('src/b', { sizeBytes: 0 })]))).toMatchObject({
    outcome: 'advisory', paths: ['src/a', 'src/b'], actual: '2 files',
  })
})

test('uses explicit duplicate groups and leaves same-sized independent files alone', () => {
  const item = rule('duplicateFiles', '', '', 'warning')
  const similar = [entry('a'), entry('b')]
  expect(check(item, inspection(similar)).outcome).toBe('passed')
  const members = similar.map(file => ({ ...file, duplicateGroupId: 'duplicate-1' }))
  const archive = inspection([...members, entry('c')], { duplicateGroups: [{ id: 'duplicate-1', paths: ['a', 'b'] }] })
  expect(check(item, archive)).toMatchObject({ outcome: 'advisory', actual: '1 group across 2 files', paths: ['a', 'b'] })
  expect(check(item, inspection(members)).outcome).toBe('unresolved')
})

test('keeps required failures visible alongside unresolved checks and reconciles counts', () => {
  const unsupported = { id: 'later', kind: 'future-rule', severity: 'warning', label: 'Future rule', config: {} } as unknown as Rule
  const checks = [rule('archiveName', 'wrong.zip'), rule('requiredFilename', 'report.pdf'), unsupported, rule('maxArchiveSize', '1')]
  const report = validateArchive(checks, inspection([], { fileCount: 1 }))
  expect(report.status).toBe('required-fix')
  expect(report.counts).toEqual({ passed: 1, 'required-fix': 1, advisory: 0, unresolved: 2 })
  expect(report.results.map(result => result.ruleId)).toEqual(checks.map(item => item.id))
  expect(validateArchive([unsupported], inspection([])).status).toBe('unresolved')
  expect(validateArchive([], inspection([])).status).toBe('unresolved')
})

test('the actual sample requirements pass against a representative complete inspection', () => {
  const requirements = sampleRequirements().rules
  const files = [entry('README.md'), entry('src/heap.cpp'), entry('src/queue.cpp'), entry('src/tests.cpp'), entry('docs/report.pdf')]
  const dirs = [entry('src', { isDirectory: true }), entry('docs', { isDirectory: true })]
  const archive = inspection([...files, ...dirs], { warnings: [{ code: 'nested_archive', message: 'Nested content is outside inspection.', path: 'extra.zip' }] })
  const report = validateArchive(requirements, archive)
  expect(report.counts).toEqual({ passed: 9, 'required-fix': 0, advisory: 0, unresolved: 0 })
  expect(report.status).toBe('passed')
  expect(validateArchive(requirements, archive)).toEqual(report)
  const advisory = validateArchive(requirements, inspection([...files, ...dirs, entry('blank', { sizeBytes: 0 })]))
  expect(advisory.status).toBe('advisory')
  expect(advisory.counts.advisory).toBe(1)
})
