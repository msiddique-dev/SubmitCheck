import { expect, test } from 'vitest'
import {
  confirmRequirements, emptyRequirements, readRequirements, removeRule,
  sampleRequirements, saveRule, storageKey, writeRequirements,
} from './requirementState'
import { describeRule, emptyDraft, parseRule } from './rules'

function filenameRule(filename: string, id = 'first') {
  const result = parseRule({ ...emptyDraft, kind: 'requiredFilename', value: filename }, id)
  if (!result.rule) throw new Error('Invalid test filename')
  return result.rule
}

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) },
  }
}

test('adds, edits and deletes requirements without mutating the original list', () => {
  const first = filenameRule('README.md')
  const added = saveRule(emptyRequirements, first).state!
  expect(added.rules).toEqual([first])

  const second = filenameRule('notes.txt', 'second')
  const beforeEdit = saveRule(added, second).state!
  const updated = filenameRule('INSTRUCTIONS.md')
  const edited = saveRule(beforeEdit, updated).state!
  expect(edited.rules).toEqual([updated, second])
  expect(beforeEdit.rules).toEqual([first, second])
  expect(removeRule(edited, 'first').rules).toEqual([second])
})

test('rejects a duplicate edit and preserves the current state', () => {
  const state = { rules: [filenameRule('README.md'), filenameRule('notes.txt', 'second')], confirmed: true }
  expect(saveRule(state, filenameRule('readme.md', 'second'))).toEqual({ error: 'This requirement is already in the list.' })
  expect(state.rules[1].config).toEqual({ filename: 'notes.txt' })
  expect(state.confirmed).toBe(true)
})

test('confirms a valid list and invalidates confirmation after adding, editing or deleting', () => {
  const first = filenameRule('README.md')
  const state = confirmRequirements({ rules: [first], confirmed: false })!
  expect(state.confirmed).toBe(true)
  expect(saveRule(state, filenameRule('notes.txt', 'second')).state?.confirmed).toBe(false)
  expect(saveRule(state, filenameRule('notes.txt')).state?.confirmed).toBe(false)
  expect(removeRule(state, first.id).confirmed).toBe(false)
  expect(confirmRequirements(emptyRequirements)).toBeNull()
  expect(confirmRequirements({ rules: [first, filenameRule('readme.MD', 'other')], confirmed: false })).toBeNull()
})

test('loads an editable draft with the nine fictional requirements and source labels', () => {
  const sample = sampleRequirements()
  expect(sample.confirmed).toBe(false)
  expect(sample.rules.every((item) => item.source === 'sample')).toBe(true)
  expect(sample.rules.map(describeRule)).toEqual([
    '23F-1234_A4.zip', 'README.md', 'At least 3 .cpp files', 'At least 1 .pdf file',
    '10 MB', 'src', '.exe', 'Flag zero-byte files', 'Flag files with identical contents',
  ])
  expect(confirmRequirements(sample)?.confirmed).toBe(true)
})

test('recovers the draft and its confirmation across reloads and can remove it from storage', () => {
  const storage = memoryStorage()
  const confirmed = confirmRequirements(sampleRequirements())!
  expect(writeRequirements(confirmed, storage)).toBe(true)
  expect(readRequirements(storage)).toEqual({ state: confirmed })
  expect(writeRequirements(emptyRequirements, storage)).toBe(true)
  expect(storage.getItem(storageKey)).toBeNull()
})

test.each([
  '{interrupted',
  JSON.stringify({ version: 0, rules: [], confirmed: false }),
  JSON.stringify({ version: 1, rules: [{ kind: 'requiredFolder', config: { path: '/src' }, id: 'bad', severity: 'warning', source: 'manual' }], confirmed: true }),
  JSON.stringify({ version: 1, rules: [{ kind: 'minCount', config: { extension: '.pdf', count: '3' }, id: 'bad', severity: 'error', source: 'manual' }], confirmed: true }),
  JSON.stringify({ version: 1, rules: [filenameRule('a.pdf'), filenameRule('A.pdf', 'other')], confirmed: true }),
])('recovers safely from invalid stored data %#', (snapshot) => {
  const storage = memoryStorage()
  storage.setItem(storageKey, snapshot)
  expect(readRequirements(storage)).toEqual({ state: emptyRequirements, notice: expect.stringMatching(/could not be restored/) })
})

test('continues with in-memory state when browser storage is blocked', () => {
  function blocked(): never { throw new Error('Storage is blocked') }
  expect(readRequirements({ getItem: blocked }).notice).toMatch(/unavailable/)
  expect(writeRequirements(sampleRequirements(), { setItem: blocked, removeItem: blocked })).toBe(false)
})
