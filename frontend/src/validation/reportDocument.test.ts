// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { ruleKinds } from '../requirements/rules'
import type { Outcome, RuleResult, ValidationReport } from './engine'
import { buildReportHtml } from './reportDocument'

const details = { archiveSizeBytes: 12345, validatedAt: '2026-12-25T08:12:00.000Z', notices: [] }

function report(outcomes: Outcome[]): ValidationReport {
  const counts = { passed: 0, 'required-fix': 0, advisory: 0, unresolved: 0 }
  const results = ruleKinds.map((kind, index): RuleResult => {
    const outcome = outcomes[index % outcomes.length]
    counts[outcome]++
    return { kind, ruleId: String(index), label: kind, severity: outcome === 'advisory' ? 'warning' : 'error',
      outcome, expected: 'Expected value', actual: 'Actual value', explanation: 'Explanation',
      correction: outcome === 'passed' ? undefined : 'Review the finding', paths: ['src/file.txt'] }
  })
  return { archiveName: 'example.zip', results, counts, status: outcomes[0] }
}

test.each([
  ['passed', 'All configured checks passed'], ['required-fix', 'Required fixes found'],
  ['advisory', 'Advisory findings only'], ['unresolved', 'Some checks could not be evaluated'],
] as const)('exports a complete %s report', (outcome, heading) => {
  const document = new DOMParser().parseFromString(buildReportHtml(report([outcome]), details), 'text/html')
  expect(document.querySelector('.summary h2')?.textContent).toBe(heading)
  expect([...document.querySelectorAll('article h3')].map(item => item.firstChild?.textContent?.trim())).toEqual(ruleKinds)
  expect([...document.querySelectorAll('.totals dd')].map(item => Number(item.textContent)).reduce((left, right) => left + right)).toBe(10)
  expect(document.body.textContent).toContain('12,345 bytes')
  expect(document.body.textContent).toContain(details.validatedAt)
})

test('escapes every user-facing field and separates notices from mixed results', () => {
  const unsafe = `<img src=x onerror="alert('test')"> & <script>test</script>`
  const model = report(['required-fix', 'unresolved', 'advisory', 'passed'])
  const [first, ...remaining] = model.results
  const html = buildReportHtml({ ...model, archiveName: unsafe, results: [
    { ...first, label: unsafe, expected: unsafe, actual: unsafe, explanation: unsafe, correction: unsafe, paths: [unsafe] }, ...remaining,
  ] }, { ...details, notices: [{ code: 'fixture', path: unsafe, message: unsafe }] })
  const document = new DOMParser().parseFromString(html, 'text/html')
  expect(document.querySelector('script, img, [onerror], link')).toBeNull()
  expect(document.body.textContent?.split(unsafe)).toHaveLength(10)
  expect([...document.querySelectorAll('section > h2')].map(item => item.textContent)).toEqual([
    'Required fixes found', 'Required fixes · 3', 'Unresolved · 3', 'Advisory · 2', 'Passed · 2', 'Archive inspection notices',
  ])
  expect(document.body.textContent).toContain('Optional advice')
})
