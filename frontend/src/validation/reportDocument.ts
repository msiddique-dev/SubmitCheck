import type { ArchiveInspection } from '../archives/archiveApi'
import type { Outcome, ValidationReport } from './engine'
import styles from './reportDocument.css?raw'

export interface ReportDetails {
  archiveSizeBytes: number
  validatedAt: string
  notices: ArchiveInspection['warnings']
}

export const outcomeOrder: readonly Outcome[] = ['required-fix', 'unresolved', 'advisory', 'passed']
export const outcomeText = {
  'required-fix': { label: 'Required fix', group: 'Required fixes', heading: 'Required fixes found' },
  unresolved: { label: 'Unable to evaluate', group: 'Unresolved', heading: 'Some checks could not be evaluated' },
  advisory: { label: 'Advisory finding', group: 'Advisory', heading: 'Advisory findings only' },
  passed: { label: 'Passed', group: 'Passed', heading: 'All configured checks passed' },
} satisfies Record<Outcome, { label: string; group: string; heading: string }>

export const reportScope = 'This report covers configured packaging checks only. Academic correctness, marks, security, and acceptance require separate review.'

export function correctionLabel(outcome: Outcome) {
  if (outcome === 'advisory') return 'Optional advice'
  if (outcome === 'unresolved') return 'How to resolve this check'
  return 'Suggested correction'
}

export function reportStatus(report: ValidationReport) {
  return report.results.length ? outcomeText[report.status].heading : 'No checks evaluated'
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

export function buildReportHtml(report: ValidationReport, details: ReportDetails) {
  const text = escapeHtml
  const totals = outcomeOrder.map(outcome => `<div><dt>${outcomeText[outcome].group}</dt><dd>${report.counts[outcome]}</dd></div>`).join('')
  const checkGroups = outcomeOrder.map(outcome => {
    const checks = report.results.filter(result => result.outcome === outcome)
    if (!checks.length) return ''
    const cards = checks.map(result => `<article>
      <h3>${text(result.label)} <span>${outcomeText[outcome].label}</span></h3>
      <p>${text(result.explanation)}</p>
      <dl class="values"><div><dt>Expected</dt><dd>${text(result.expected)}</dd></div><div><dt>Actual</dt><dd>${text(result.actual)}</dd></div></dl>
      ${result.correction ? `<p><strong>${correctionLabel(outcome)}</strong><br>${text(result.correction)}</p>` : ''}
      ${result.paths.length ? `<p><strong>Related paths</strong></p><ul>${result.paths.map(path => `<li>${text(path)}</li>`).join('')}</ul>` : ''}
    </article>`).join('')
    return `<section><h2>${outcomeText[outcome].group} · ${checks.length}</h2>${cards}</section>`
  }).join('')
  const notices = details.notices.map(notice => `<li>${notice.path ? `<strong>${text(notice.path)}</strong> · ` : ''}${text(notice.message)}</li>`).join('')

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>SubmitCheck validation report</title><style>${styles}</style></head>
<body><main>
<header><p class="brand">SubmitCheck</p><h1>Submission validation report</h1></header>
<dl class="facts"><div><dt>Archive</dt><dd>${text(report.archiveName)}</dd></div>
<div><dt>Compressed size</dt><dd>${details.archiveSizeBytes.toLocaleString('en-US')} bytes</dd></div>
<div><dt>Validated at (UTC)</dt><dd>${text(details.validatedAt)}</dd></div>
<div><dt>Configured requirements</dt><dd>${report.results.length}</dd></div></dl>
<section class="summary"><h2>${reportStatus(report)}</h2><dl class="totals">${totals}</dl></section>
<p class="scope">${reportScope}</p>
${checkGroups}
<section><h2>Archive inspection notices</h2>${notices ? `<ul>${notices}</ul>` : '<p>No inspection notices.</p>'}</section>
</main></body></html>`
}

export function downloadReport(html: string) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'submitcheck-validation-report.html'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
