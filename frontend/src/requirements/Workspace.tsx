import { ArrowLeft, ArrowRight, Check, ChevronDown, ClipboardList, FlaskConical, LockKeyhole, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Submission } from '../archives/Submission'
import type { ArchiveInspection } from '../archives/archiveApi'
import { useArchiveSession } from '../archives/useArchiveSession'
import { Dialog } from '../components/Dialog'
import { PdfRequirements } from '../documents/PdfRequirements'
import { ValidationView } from '../validation/ValidationView'
import { validateArchive } from '../validation/engine'
import type { ValidationReport } from '../validation/engine'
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
const stepDescriptions = [
  'Build the checklist your assignment submission needs to meet.',
  'Upload your ZIP and inspect the files before running your checklist.',
  'Compare the inspected ZIP with your confirmed requirements.',
  'Review corrections and export your submission validation report.',
]

interface Run {
  archive: ArchiveInspection
  rules: readonly Rule[]
  report: ValidationReport
  validatedAt: string
}

export function Workspace({ sampleRequested, workspaceHash, submissionRequested, submissionHash, validationRequested, validationHash, resultsRequested, resultsHash }: {
  sampleRequested: boolean; workspaceHash: string; submissionRequested: boolean; submissionHash: string;
  validationRequested: boolean; validationHash: string; resultsRequested: boolean; resultsHash: string
}) {
  const [saved] = useState(() => readRequirements())
  const [requirements, setRequirements] = useState(saved.state)
  const [reviewing, setReviewing] = useState(saved.state.confirmed)
  const [run, setRun] = useState<Run | null>(null)
  const [notice, setNotice] = useState(saved.notice)
  const [announcement, setAnnouncement] = useState('')
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const { rules, confirmed } = requirements
  const issue = ruleSetIssue(rules)
  const checklistReady = confirmed && rules.length > 0 && !issue
  const showingSubmission = checklistReady && submissionRequested
  const archiveSession = useArchiveSession(showingSubmission, () => setRun(null))
  const archive = archiveSession.upload.status === 'inspected' ? archiveSession.upload.archive : null
  const currentRun = checklistReady && run && run.archive === archive && run.rules === rules ? run : null
  const showingValidation = validationRequested && currentRun !== null
  const showingResults = resultsRequested && currentRun !== null
  const pastRequirements = showingSubmission || showingValidation || showingResults
  const wasPastRequirements = useRef(pastRequirements)
  const hasSample = rules.some((rule) => rule.source === 'sample')

  const update = useCallback((next: RequirementState, message: string) => {
    setRun(null)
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
    if (submissionRequested && !checklistReady) window.location.replace(workspaceHash)
    if ((validationRequested || resultsRequested) && !currentRun) window.location.replace(checklistReady ? submissionHash : workspaceHash)
    if (wasPastRequirements.current && !pastRequirements) title.current?.focus()
    wasPastRequirements.current = pastRequirements
  }, [checklistReady, currentRun, pastRequirements, resultsRequested, submissionHash, submissionRequested, validationRequested, workspaceHash])

  function runValidation() {
    if (!checklistReady || !archive) return
    setRun({ archive, rules, report: validateArchive(rules, archive), validatedAt: new Date().toISOString() })
    window.location.hash = validationHash
  }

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

  const currentStep = showingResults ? 3 : showingValidation ? 2 : showingSubmission ? 1 : 0
  const stageStatus = [confirmed ? 'Confirmed' : 'Current step', showingSubmission ? 'Current step' : archive ? 'Inspected' : confirmed ? 'Available' : 'After confirmation',
    showingValidation ? 'Current step' : currentRun ? 'Completed' : checklistReady && archive ? 'Available' : 'After inspection',
    showingResults ? 'Current step' : currentRun ? 'Available' : 'After validation']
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
        <p>{stepDescriptions[currentStep]}</p>
      </div>

      <ol className="progress-steps wide-progress" aria-label="Submission progress">{stages}</ol>
      <details className="compact-progress">
        <summary>
          <span className="compact-step">
            <span>Step {currentStep + 1} of {progressSteps.length}</span>
            <strong>{progressSteps[currentStep]}{currentStep === 0 && confirmed && ' · Confirmed'}</strong>
          </span>
          <span className="compact-expand">All stages <ChevronDown size={16} aria-hidden="true" /></span>
          <progress className="progress-track" max={progressSteps.length} value={currentStep + 1} aria-hidden="true" />
        </summary>
        <ol className="progress-steps" aria-label="Submission progress">{stages}</ol>
      </details>

      {(showingValidation || showingResults) && currentRun ? (
        <ValidationView key={currentStep} report={currentRun.report} submissionHash={submissionHash} workspaceHash={workspaceHash}
          resultsHash={resultsHash} details={showingResults ? { archiveSizeBytes: currentRun.archive.archiveSizeBytes,
            validatedAt: currentRun.validatedAt, notices: currentRun.archive.warnings } : undefined} />
      ) : showingSubmission ? (
        <Submission session={archiveSession} onBack={() => { window.location.hash = workspaceHash }} onValidate={runValidation} />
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

            <div hidden={reviewing}>
              <PdfRequirements rules={rules} hasPdfRules={rules.some(rule => rule.source === 'pdf')} onSave={save}
                removePdfRules={() => update({ confirmed: false, rules: rules.filter(rule => rule.source !== 'pdf') }, 'Previous PDF rules cleared.')} />
            </div>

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
