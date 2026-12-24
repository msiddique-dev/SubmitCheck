import { ArrowLeft, Check, CircleAlert, CircleHelp, ClipboardList, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Outcome, ValidationReport } from './engine'
import './validation.css'

const outcomes = {
  'required-fix': { label: 'Required fix', filter: 'Required fixes', icon: CircleAlert, heading: 'Required fixes found' },
  unresolved: { label: 'Unable to evaluate', filter: 'Unresolved', icon: CircleHelp, heading: 'Some checks could not be evaluated' },
  advisory: { label: 'Advisory finding', filter: 'Advisory', icon: TriangleAlert, heading: 'Advisory findings only' },
  passed: { label: 'Passed', filter: 'Passed', icon: Check, heading: 'All configured checks passed' },
} satisfies Record<Outcome, { label: string; filter: string; icon: typeof Check; heading: string }>

const priority: readonly Outcome[] = ['required-fix', 'unresolved', 'advisory', 'passed']
type Filter = 'all' | Outcome

export function ValidationView({ report, submissionHash, workspaceHash }: {
  report: ValidationReport; submissionHash: string; workspaceHash: string
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const title = useRef<HTMLHeadingElement>(null)
  const { counts, results, status } = report
  const statusInfo = outcomes[status]
  const StatusIcon = statusInfo.icon
  const visible = filter === 'all'
    ? priority.flatMap(outcome => results.filter(result => result.outcome === outcome))
    : results.filter(result => result.outcome === filter)

  useEffect(() => { title.current?.focus() }, [])

  return (
    <section className="requirements-panel validation-panel" aria-labelledby="validation-title">
      <div className="panel-heading">
        <div className="validation-heading">
          <h2 id="validation-title" tabIndex={-1} ref={title}>Validation</h2>
          <p>{report.archiveName} · {results.length} {results.length === 1 ? 'requirement' : 'requirements'} evaluated</p>
        </div>
        <div className="actions validation-navigation">
          <a className="button button-secondary" href={workspaceHash}><ClipboardList size={17} aria-hidden="true" /> Back to requirements</a>
          <a className="button button-secondary" href={submissionHash}><ArrowLeft size={17} aria-hidden="true" /> Back to submission</a>
        </div>
      </div>

      <div className="validation-body">
        <div className="validation-summary" data-outcome={status}>
          <StatusIcon size={25} aria-hidden="true" />
          <div>
            <h3>{results.length ? statusInfo.heading : 'No checks evaluated'}</h3>
            {status === 'required-fix' && counts.unresolved > 0 && <p>Some checks also could not be evaluated.</p>}
            <dl className="validation-counts">
              <div><dt>Passed</dt><dd>{counts.passed}</dd></div>
              <div><dt>Required fixes</dt><dd>{counts['required-fix']}</dd></div>
              <div><dt>Advisory</dt><dd>{counts.advisory}</dd></div>
              {counts.unresolved > 0 && <div><dt>Unresolved</dt><dd>{counts.unresolved}</dd></div>}
            </dl>
          </div>
        </div>

        <p className="validation-scope">These checks cover submission packaging. Passing them does not guarantee academic correctness, marks, or acceptance.</p>

        <div className="validation-filters" role="group" aria-label="Filter rule results">
          <button className="validation-filter" type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All checks</button>
          {priority.filter(outcome => outcome !== 'unresolved' || counts.unresolved > 0).map(outcome => (
            <button className="validation-filter" key={outcome} type="button" aria-pressed={filter === outcome}
              onClick={() => setFilter(outcome)}>{outcomes[outcome].filter}</button>
          ))}
        </div>
        <p className="sr-only" role="status">{visible.length} {visible.length === 1 ? 'check' : 'checks'} shown</p>

        {visible.length ? (
          <ul className="validation-rules" aria-label="Rule results">
            {visible.map(result => {
              const outcome = outcomes[result.outcome]
              const Icon = outcome.icon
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
                  {result.correction && <p className="validation-correction"><strong>Suggested correction</strong> {result.correction}</p>}
                  {result.paths.length > 0 && <details className="validation-paths">
                    <summary>{result.paths.length} related {result.paths.length === 1 ? 'path' : 'paths'}</summary>
                    <ul>{result.paths.map(path => <li key={path}>{path}</li>)}</ul>
                  </details>}
                </li>
              )
            })}
          </ul>
        ) : <p className="validation-empty">No checks match this filter.</p>}
      </div>
    </section>
  )
}
