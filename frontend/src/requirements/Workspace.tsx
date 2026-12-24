import { ArrowLeft, ArrowRight, Check, ChevronDown, ClipboardList, FlaskConical, LockKeyhole, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Submission } from '../archives/Submission'
import { useArchiveSession } from '../archives/useArchiveSession'
import { Dialog } from '../components/Dialog'
import {
  confirmRequirements, emptyRequirements, readRequirements, removeRule,
  sampleRequirements, saveRule, writeRequirements,
} from './requirementState'
import type { RequirementState } from './requirementState'
import { RuleEditor } from './RuleEditor'
import { RequirementSummary, RuleList } from './RuleList'
import { ruleSetIssue } from './rules'
import type { Rule } from './rules'

type OpenDialog = { kind: 'editor'; rule?: Rule } | { kind: 'clear' } | { kind: 'sample' }

const progressSteps = ['Requirements', 'Submission', 'Validation', 'Results']

export function Workspace({ sampleRequested, workspaceHash, submissionRequested, submissionHash }: {
  sampleRequested: boolean; workspaceHash: string; submissionRequested: boolean; submissionHash: string
}) {
  const [saved] = useState(() => readRequirements())
  const [requirements, setRequirements] = useState(saved.state)
  const [reviewing, setReviewing] = useState(saved.state.confirmed)
  const [notice, setNotice] = useState(saved.notice)
  const [announcement, setAnnouncement] = useState('')
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const { rules, confirmed } = requirements
  const showingSubmission = confirmed && submissionRequested
  const archiveSession = useArchiveSession(showingSubmission)
  const wasShowingSubmission = useRef(showingSubmission)
  const hasSample = rules.some((rule) => rule.source === 'sample')
  const issue = ruleSetIssue(rules)

  const update = useCallback((next: RequirementState, message: string) => {
    setRequirements(next)
    setAnnouncement(message)
    setNotice(writeRequirements(next) ? undefined : 'Browser storage is unavailable. Changes may be lost on refresh.')
  }, [])

  useEffect(() => {
    if (!sampleRequested || window.location.hash !== '#/requirements/sample') return
    window.history.replaceState(null, '', workspaceHash)
    if (saved.state.rules.length) setDialog({ kind: 'sample' })
    else update(sampleRequirements(), 'Nine fictional sample requirements loaded.')
  }, [sampleRequested, saved, update, workspaceHash])

  useEffect(() => {
    if (submissionRequested && !confirmed) window.location.replace(workspaceHash)
    if (wasShowingSubmission.current && !showingSubmission) title.current?.focus()
    wasShowingSubmission.current = showingSubmission
  }, [confirmed, showingSubmission, submissionRequested, workspaceHash])

  function changeView(review: boolean) {
    setReviewing(review)
    requestAnimationFrame(() => title.current?.focus())
  }

  function loadSample() {
    setDialog(null)
    setReviewing(false)
    update(sampleRequirements(), 'Nine fictional sample requirements loaded.')
  }

  function save(rule: Rule) {
    const result = saveRule(requirements, rule)
    if (!result.state) return result.error
    setDialog(null)
    update(result.state, 'Requirement saved.')
  }

  function confirm() {
    const next = confirmRequirements(requirements)
    if (next) update(next, 'Requirements confirmed.')
  }

  const currentStep = showingSubmission ? 1 : 0
  const stageStatus = [confirmed ? 'Confirmed' : 'Current step', showingSubmission ? 'Current step' : confirmed ? 'Available' : 'After confirmation', 'Upcoming', 'Upcoming']
  const stages = progressSteps.map((step, index) => (
    <li className={index === currentStep ? 'current-step' : undefined} key={step} aria-current={index === currentStep ? 'step' : undefined}>
      <span className="step-index" aria-hidden="true">{index + 1}</span>
      <span className="step-text"><strong>{step}</strong><span>{stageStatus[index]}</span></span>
    </li>
  ))

  return (
    <main id="content" tabIndex={-1} className="shell workspace">
      <a className="back-link" href="#"><ArrowLeft size={16} aria-hidden="true" /> Back to home</a>
      <div className="workspace-intro">
        <h1>Submission workspace</h1>
        <p>Build the checklist your assignment submission needs to meet.</p>
      </div>

      <ol className="progress-steps wide-progress" aria-label="Submission progress">{stages}</ol>
      <details className="compact-progress">
        <summary>
          <span className="compact-step">
            <span>Step {currentStep + 1} of {progressSteps.length}</span>
            <strong>{progressSteps[currentStep]}{!showingSubmission && confirmed && ' · Confirmed'}</strong>
          </span>
          <span className="compact-expand">All stages <ChevronDown size={16} aria-hidden="true" /></span>
          <progress className="progress-track" max={progressSteps.length} value={currentStep + 1} aria-hidden="true" />
        </summary>
        <ol className="progress-steps" aria-label="Submission progress">{stages}</ol>
      </details>

      {showingSubmission ? (
        <Submission session={archiveSession} onBack={() => { window.location.hash = workspaceHash }} />
      ) : (
        <>
          <section className="requirements-panel" aria-labelledby="requirements-title">
            <div className="panel-heading">
              <div>
                <h2 id="requirements-title" ref={title} tabIndex={-1}>{reviewing ? 'Review requirements' : 'Requirements'}</h2>
                <RequirementSummary rules={rules} />
                <p>{reviewing ? 'Review each rule and its priority before confirming your checklist.' : 'Add rules from your assignment brief, then review them together.'}</p>
              </div>
              {!reviewing && (
                <button ref={addButton} className="button button-primary" type="button" onClick={() => setDialog({ kind: 'editor' })}>
                  <Plus size={18} aria-hidden="true" /> Add requirement
                </button>
              )}
            </div>

            {notice && <p className="panel-notice" role="status">{notice}</p>}
            {confirmed && <p className="confirmed-banner"><Check size={18} aria-hidden="true" /> Requirements confirmed.</p>}
            {hasSample && <p className="sample-banner"><FlaskConical size={17} aria-hidden="true" /><span><strong>Fictional sample · Data Structures, Assignment 4.</strong> You can edit or remove the example rules.</span></p>}
            {issue && <p className="panel-notice" role="alert">{issue}</p>}

            {rules.length > 0 ? (
              reviewing ? <RuleList rules={rules} /> : <RuleList rules={rules}
                onEdit={(rule) => setDialog({ kind: 'editor', rule })}
                onDelete={(rule) => {
                  update(removeRule(requirements, rule.id), 'Requirement deleted.')
                  addButton.current?.focus()
                }} />
            ) : (
              <div className="empty-rules">
                <span className="icon-tile"><ClipboardList size={25} aria-hidden="true" /></span>
                <h3>No requirements yet</h3>
                <p>Add a rule such as a required filename, or try the fictional assignment to see how a checklist is structured.</p>
              </div>
            )}

            <div className="panel-footer">
              {reviewing ? (
                <>
                  <button className="button button-secondary" type="button" onClick={() => changeView(false)}><ArrowLeft size={17} aria-hidden="true" /> Edit requirements</button>
                  {confirmed
                    ? <a className="button button-primary" href={submissionHash}>Continue to submission <ArrowRight size={17} aria-hidden="true" /></a>
                    : <button className="button button-primary" type="button" onClick={confirm} disabled={Boolean(issue) || !rules.length}><Check size={17} aria-hidden="true" /> Confirm requirements</button>}
                </>
              ) : (
                <>
                  <div className="actions panel-secondary">
                    <button className="button button-secondary" type="button" onClick={() => rules.length ? setDialog({ kind: 'sample' }) : loadSample()}>
                      <FlaskConical size={17} aria-hidden="true" /> Load sample requirements
                    </button>
                    <button className="button button-quiet clear-button" type="button" disabled={!rules.length && !notice} onClick={() => setDialog({ kind: 'clear' })}>
                      <Trash2 size={17} aria-hidden="true" /> Clear requirements
                    </button>
                  </div>
                  <button className="button button-primary" type="button" onClick={() => changeView(true)} disabled={!rules.length || Boolean(issue)}>
                    Review and confirm <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </section>

          <div className="workspace-notes">
            <p><LockKeyhole size={16} aria-hidden="true" /> Requirements are saved in this browser.</p>
          </div>
        </>
      )}
      <p className="sr-only" role="status">{announcement}</p>

      {dialog?.kind === 'editor' && <RuleEditor rule={dialog.rule} onClose={() => setDialog(null)} onSave={save} />}
      {dialog?.kind === 'clear' && (
        <Dialog title="Clear all requirements?" subtitle="This removes the saved rules and their confirmation from this browser." onClose={() => setDialog(null)}>
          <div className="dialog-actions actions">
            <button data-initial-focus className="button button-secondary" type="button" onClick={() => setDialog(null)}>Cancel</button>
            <button className="button button-danger" type="button" onClick={() => {
              setDialog(null)
              update(emptyRequirements, 'Saved requirements cleared.')
              requestAnimationFrame(() => addButton.current?.focus())
            }}>Clear requirements</button>
          </div>
        </Dialog>
      )}
      {dialog?.kind === 'sample' && (
        <Dialog title="Replace current requirements?" subtitle="Loading the fictional sample replaces this checklist and resets its confirmation." onClose={() => setDialog(null)}>
          <div className="dialog-actions actions">
            <button data-initial-focus className="button button-secondary" type="button" onClick={() => setDialog(null)}>Keep current requirements</button>
            <button className="button button-primary" type="button" onClick={loadSample}>Replace with sample</button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
