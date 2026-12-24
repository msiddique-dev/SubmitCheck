import { ArrowLeft, ArrowRight, Check, CircleAlert, CircleHelp, ClipboardList, Download, Printer, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Outcome, ValidationReport } from './engine'
import { buildReportHtml, correctionLabel, downloadReport, outcomeOrder, outcomeText, reportScope, reportStatus } from './reportDocument'
import type { ReportDetails } from './reportDocument'
import './validation.css'

const icons = { 'required-fix': CircleAlert, unresolved: CircleHelp, advisory: TriangleAlert, passed: Check }

type Filter = 'all' | Outcome

export function ValidationView({ report, submissionHash, workspaceHash, resultsHash, details }: {
  report: ValidationReport; submissionHash: string; workspaceHash: string; resultsHash: string; details?: ReportDetails
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const title = useRef<HTMLHeadingElement>(null)
  const { counts, results, status } = report
  const printFrame = useRef<HTMLIFrameElement>(null)
  const StatusIcon = icons[status]
  const visible = filter === 'all'
    ? outcomeOrder.flatMap(outcome => results.filter(result => result.outcome === outcome))
    : results.filter(result => result.outcome === filter)

  useEffect(() => {
    title.current?.focus()
    return () => printFrame.current?.remove()
  }, [])

  function printReport(html: string) {
    printFrame.current?.remove()
    const frame = document.createElement('iframe')
    frame.title = 'SubmitCheck printable report'
    frame.className = 'validation-print-frame'
    frame.setAttribute('aria-hidden', 'true')
    frame.tabIndex = -1
    frame.onload = () => {
      if (!frame.isConnected || !frame.contentWindow) return
      frame.contentWindow.addEventListener('afterprint', () => frame.remove(), { once: true })
      frame.contentWindow.print()
    }
    frame.srcdoc = html
    printFrame.current = frame
    document.body.append(frame)
  }

  return (
    <section className="requirements-panel validation-panel" aria-labelledby="validation-title">
      <div className="panel-heading">
        <div className="validation-heading">
          <h2 id="validation-title" tabIndex={-1} ref={title}>{details ? 'Submission validation report' : 'Validation'}</h2>
          <p>{report.archiveName} · {results.length} {results.length === 1 ? 'requirement' : 'requirements'} evaluated</p>
        </div>
        <div className="actions validation-navigation">
          <a className="button button-secondary" href={workspaceHash}><ClipboardList size={17} aria-hidden="true" /> Back to requirements</a>
          <a className="button button-secondary" href={submissionHash}><ArrowLeft size={17} aria-hidden="true" /> Back to submission</a>
          {!details && <a className="button button-primary" href={resultsHash}>View report <ArrowRight size={17} aria-hidden="true" /></a>}
        </div>
      </div>

      <div className="validation-body">
        {details && <>
          <dl className="validation-values report-metadata">
            <div><dt>Compressed ZIP size</dt><dd>{details.archiveSizeBytes.toLocaleString()} bytes</dd></div>
            <div><dt>Validated at</dt><dd><time dateTime={details.validatedAt}>{new Date(details.validatedAt).toLocaleString()}</time></dd></div>
          </dl>
          <div className="actions report-actions">
            <button className="button button-primary" type="button" onClick={() => downloadReport(buildReportHtml(report, details))}><Download size={17} aria-hidden="true" /> Download HTML report</button>
            <button className="button button-secondary" type="button" onClick={() => printReport(buildReportHtml(report, details))}><Printer size={17} aria-hidden="true" /> Print / Save as PDF</button>
          </div>
        </>}
        <div className="validation-summary" data-outcome={status}>
          <StatusIcon size={25} aria-hidden="true" />
          <div>
            <h3>{reportStatus(report)}</h3>
            {status === 'required-fix' && counts.unresolved > 0 && <p>Some checks also could not be evaluated.</p>}
            <dl className="validation-counts">
              <div><dt>Passed</dt><dd>{counts.passed}</dd></div>
              <div><dt>Required fixes</dt><dd>{counts['required-fix']}</dd></div>
              <div><dt>Advisory</dt><dd>{counts.advisory}</dd></div>
              {counts.unresolved > 0 && <div><dt>Unresolved</dt><dd>{counts.unresolved}</dd></div>}
            </dl>
          </div>
        </div>

        <p className="validation-scope">{reportScope}</p>

        <div className="validation-filters" role="group" aria-label="Filter rule results">
          <button className="validation-filter" type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All checks</button>
          {outcomeOrder.filter(outcome => outcome !== 'unresolved' || counts.unresolved > 0).map(outcome => (
            <button className="validation-filter" key={outcome} type="button" aria-pressed={filter === outcome}
              onClick={() => setFilter(outcome)}>{outcomeText[outcome].group}</button>
          ))}
        </div>
        <p className="sr-only" role="status">{visible.length} {visible.length === 1 ? 'check' : 'checks'} shown</p>

        {visible.length ? (
          <ul className="validation-rules" aria-label="Rule results">
            {visible.map(result => {
              const outcome = outcomeText[result.outcome]
              const Icon = icons[result.outcome]
              return (
                <li className="validation-rule" key={result.ruleId}>
                  <div className="validation-rule-heading">
                    <h3>{result.label}</h3>
                    <span className="validation-outcome" data-outcome={result.outcome}>
                      <Icon size={15} aria-hidden="true" /> {outcome.label}
                    </span>
                  </div>
                  <p>{result.explanation}</p>
                  <dl className="validation-values">
                    <div><dt>Expected</dt><dd>{result.expected}</dd></div>
                    <div><dt>Actual</dt><dd>{result.actual}</dd></div>
                  </dl>
                  {result.correction && <p className="validation-correction"><strong>{correctionLabel(result.outcome)}</strong> {result.correction}</p>}
                  {result.paths.length > 0 && <details className="validation-paths">
                    <summary>{result.paths.length} related {result.paths.length === 1 ? 'path' : 'paths'}</summary>
                    <ul>{result.paths.map(path => <li key={path}>{path}</li>)}</ul>
                  </details>}
                </li>
              )
            })}
          </ul>
        ) : <p className="validation-empty">No checks match this filter.</p>}
        {details && <section className="archive-findings" aria-labelledby="report-notices-title">
          <h3 id="report-notices-title">Archive inspection notices</h3>
          {details.notices.length ? <ul>{details.notices.map(notice => (
            <li key={`${notice.code}-${notice.path ?? ''}`}>{notice.path && <strong>{notice.path} · </strong>}{notice.message}</li>
          ))}</ul> : <p>No inspection notices.</p>}
        </section>}
      </div>
    </section>
  )
}
