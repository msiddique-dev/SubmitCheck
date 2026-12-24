import { expect, test } from 'vitest'
import { draftFromRule, emptyDraft, parseRule, ruleSetIssue } from './rules'
import type { Rule, RuleKind } from './rules'

function rule(kind: RuleKind, value = '', limit = '', id = `${kind}-${value}-${limit}`): Rule {
  const parsed = parseRule({ ...emptyDraft, kind, value, limit }, id)
  if (!parsed.rule) throw new Error(`Invalid test requirement: ${kind} ${value}`)
  return parsed.rule
}

test('creates typed rules with a label, identity, source and severity', () => {
  expect(rule('archiveName', '  A4.zip  ', '', 'assignment')).toEqual({
    kind: 'archiveName', id: 'assignment', label: 'Exact archive filename',
    config: { filename: 'A4.zip' }, severity: 'error', source: 'manual',
  })
  expect(rule('requiredExtension', 'PDF').config).toEqual({ extension: '.pdf' })
  expect(rule('requiredFolder', 'project/src').config).toEqual({ path: 'project/src' })
  expect(rule('emptyFiles').config).toEqual({})
  expect(rule('duplicateFiles').config).toEqual({})
})

test.each<[RuleKind, string, string, string]>([
  ['archiveName', '', '', 'value'],
  ['archiveName', '.zip', '', 'value'],
  ['archiveName', 'assignment.pdf', '', 'value'],
  ['requiredFilename', 'src/file.cpp', '', 'value'],
  ['requiredFilename', ' ', '', 'value'],
  ['requiredFolder', 'src/../private', '', 'value'],
  ['requiredFolder', '/src', '', 'value'],
  ['requiredFolder', 'src\\nested', '', 'value'],
  ['requiredExtension', '*.pdf', '', 'value'],
  ['requiredExtension', '.ſ', '', 'value'],
  ['forbiddenExtension', 'tar.gz', '', 'value'],
  ['minCount', '.cpp', '-1', 'limit'],
  ['maxCount', '.cpp', '2.5', 'limit'],
  ['maxCount', '.cpp', '9007199254740992', 'limit'],
  ['minCount', '.cpp', '', 'limit'],
  ['maxArchiveSize', '0', '', 'value'],
  ['maxArchiveSize', '1e2', '', 'value'],
  ['maxArchiveSize', '0.0000001', '', 'value'],
  ['maxArchiveSize', '9007199255', '', 'value'],
])('rejects invalid %s input (%s, %s)', (kind, value, limit, field) => {
  expect(parseRule({ ...emptyDraft, kind, value, limit }, 'invalid').errors).toHaveProperty(field)
})

test('converts decimal MB to integer bytes and restores exact form values', () => {
  const item = rule('maxArchiveSize', '10.123456')
  expect(item.config).toEqual({ bytes: 10_123_456 })
  expect(draftFromRule(item).value).toBe('10.123456')
  expect(rule('maxArchiveSize', '0.000001').config).toEqual({ bytes: 1 })
})

test('detects duplicates after normalizing casing, counts and extension formatting', () => {
  const duplicate = { ...rule('minCount', '.CPP', '03'), severity: 'warning' } as const
  expect(ruleSetIssue([rule('minCount', 'cpp', '3'), duplicate])).toMatch(/already in the list/)
  expect(ruleSetIssue([rule('requiredFilename', 'README.md'), rule('requiredFilename', 'readme.MD')])).toMatch(/already in the list/)
})

test('rejects mismatched archive names and required extensions that are forbidden', () => {
  expect(ruleSetIssue([rule('archiveName', 'a.zip'), rule('archiveName', 'b.zip')])).toMatch(/two different/)
  expect(ruleSetIssue([rule('requiredExtension', '.pdf'), rule('forbiddenExtension', '.pdf')])).toMatch(/required and forbidden/)
  expect(ruleSetIssue([rule('forbiddenExtension', '.pdf'), rule('requiredFilename', 'report.PDF')])).toMatch(/required and forbidden/)
  expect(ruleSetIssue([rule('forbiddenExtension', '.cpp'), rule('minCount', '.cpp', '1')])).toMatch(/required and forbidden/)
})

test('combines effective count limits by extension and accepts equal bounds', () => {
  expect(ruleSetIssue([rule('minCount', '.cpp', '3'), rule('maxCount', 'CPP', '3')])).toBeUndefined()
  expect(ruleSetIssue([rule('maxCount', '.cpp', '2'), rule('minCount', '.cpp', '3')])).toBe('.cpp files require at least 3, but the maximum is 2.')
  expect(ruleSetIssue([rule('minCount', '.cpp', '3'), rule('maxCount', '.pdf', '0')])).toBeUndefined()
  expect(ruleSetIssue([rule('minCount', '.cpp', '0'), rule('forbiddenExtension', '.cpp')])).toBeUndefined()
  expect(ruleSetIssue([rule('maxCount', '.pdf', '0'), rule('requiredExtension', '.pdf')])).toMatch(/maximum is 0/)
  expect(ruleSetIssue([rule('maxCount', '.h', '1'), rule('requiredFilename', 'a.h'), rule('requiredFilename', 'b.h')])).toMatch(/at least 2/)
})
