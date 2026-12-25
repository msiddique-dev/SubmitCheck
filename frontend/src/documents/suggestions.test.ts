import { expect, test } from 'vitest'
import { emptyRequirements, readRequirements, saveRule, storageKey, writeRequirements } from '../requirements/requirementState'
import { suggestRequirements } from './suggestions'

const lines = [
  'Name the ZIP as 23F-1234_A4.zip.', 'Include README.md.', 'Include a .pdf file.',
  'Include at least 3 .cpp files.', 'Include at most 6 .cpp files.', 'Maximum ZIP size: 10 MB.',
  'Do not include .exe files.', 'Include the folder src.', 'No empty files.', 'No duplicate files.',
]

test('proposes all ten rules and preserves exact source lines and page references', () => {
  const result = suggestRequirements([{ number: 1, text: lines.slice(0, 5).join('\n') }, { number: 2, text: lines.slice(5).join('\n') }])
  expect(result.instructions.map(item => item.rule?.kind)).toEqual([
    'archiveName', 'requiredFilename', 'requiredExtension', 'minCount', 'maxCount',
    'maxArchiveSize', 'forbiddenExtension', 'requiredFolder', 'emptyFiles', 'duplicateFiles',
  ])
  expect(result.instructions.map(item => item.excerpt)).toEqual(lines)
  expect(result.instructions.map(item => item.page)).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2])
  expect(result.instructions.every(item => !item.needsClarification)).toBe(true)
})

test.each([['10 MB', 10_000_000], ['10 MiB', 10_485_760], ['1.5 KiB', 1536], ['50 bytes', 50]])('converts %s into exact bytes', (input, bytes) => {
  expect(suggestRequirements([{ number: 1, text: `Maximum ZIP size: ${input}.` }]).instructions[0].rule?.config).toEqual({ bytes })
})

test.each([
  'Name the ZIP as <roll_number>_A4.zip.', 'Name the ZIP as STUDENT_ID_A4.zip.', 'Include README.md or notes.txt.',
  'Do not forget to include README.md if requested.', 'Maximum ZIP size: 1.1 KiB.', 'Submit a ZIP or a TAR archive.',
  'Include README.md and any other files requested.', 'Here is an example: Include a .pdf file.',
])('leaves %s visible without a proposal', text => {
  expect(suggestRequirements([{ number: 1, text }]).instructions[0]).toMatchObject({ excerpt: text, needsClarification: true, rule: undefined })
})

test('requires clarification for conflicting counts, collective caps and adjacent alternatives', () => {
  const inputs = [lines[0] + '\nAlternatively submit a TAR.', 'Include at least 4 .cpp files.\nInclude at most 2 .cpp files.',
    'Include a.cpp.\nInclude b.cpp.\nInclude at most 1 .cpp file.']
  for (const text of inputs) {
    expect(suggestRequirements([{ number: 1, text }]).instructions.every(item => item.needsClarification)).toBe(true)
  }
})

test('reads legacy rules and keeps PDF references without storing extracted excerpts', () => {
  const storage = new Map<string, string>()
  const adapter = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => { storage.set(key, value) } }
  const item = suggestRequirements([{ number: 2, text: lines[1] }]).instructions[0]
  storage.set(storageKey, JSON.stringify({ version: 1, rules: [item.rule], confirmed: true }))
  expect(readRequirements(adapter).state.confirmed).toBe(true)
  const addition = saveRule(emptyRequirements, { ...item.rule!, source: 'pdf', pdfSource: { filename: 'fictional.pdf', page: 2 } })
  expect(addition.state?.confirmed).toBe(false)
  writeRequirements(addition.state!, { ...adapter, removeItem: key => { storage.delete(key) } })
  expect(storage.get(storageKey)).not.toContain(item.excerpt)
  expect(readRequirements(adapter).state.rules[0].pdfSource).toEqual({ filename: 'fictional.pdf', page: 2 })
})
