import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { RequirementSummary, RuleList } from './RuleList'
import { sampleRequirements } from './requirementState'
import type { Rule } from './rules'

const samples = sampleRequirements().rules
const manual: Rule = {
  id: 'manual-review', label: 'Required filename', kind: 'requiredFilename',
  config: { filename: 'reflection.md' }, severity: 'warning', source: 'manual',
}

function summaryText(rules: readonly Rule[]) {
  return renderToStaticMarkup(<RequirementSummary rules={rules} />).replace(/<[^>]+>/g, '')
}

test('summarizes an empty list and a single requirement', () => {
  expect(summaryText([])).toBe('0 requirements')
  expect(summaryText([manual])).toBe('1 requirement · 0 required · 1 advisory')
})

test('counts required and advisory rules as the list changes', () => {
  expect(summaryText(samples)).toBe('9 requirements · 7 required · 2 advisory')
  expect(summaryText([...samples, manual])).toBe('10 requirements · 7 required · 3 advisory')
})

test('omits row-level source badges when all rules are samples', () => {
  const markup = renderToStaticMarkup(<RuleList rules={samples} />)
  expect(markup).not.toContain('sample-badge')
  expect(markup).toContain('>Required<')
  expect(markup).toContain('>Advisory<')
})

test('labels the sample row when it appears next to a manual rule', () => {
  const markup = renderToStaticMarkup(<RuleList rules={[samples[0], manual]} />)
  const rows = markup.match(/<li\b[^>]*>.*?<\/li>/g) ?? []
  expect(rows).toHaveLength(2)
  expect(rows[0]).toContain('sample-badge">Sample<')
  expect(rows[1]).toContain('reflection.md')
  expect(rows[1]).not.toContain('sample-badge')
})

test('omits source badges when all rules were entered manually', () => {
  expect(renderToStaticMarkup(<RuleList rules={[manual]} />)).not.toContain('sample-badge')
})
