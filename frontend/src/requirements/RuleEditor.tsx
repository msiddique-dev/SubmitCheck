import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Dialog } from '../components/Dialog'
import { draftFromRule, emptyDraft, parseRule, ruleKinds, ruleLabels } from './rules'
import type { PdfSource, Rule, RuleKind, Severity } from './rules'

const fieldDetails: Partial<Record<RuleKind, { label: string; example: string; help: string }>> = {
  archiveName: { label: 'Archive filename', example: '23F-1234_A4.zip', help: 'Copy the exact ZIP name from your assignment brief, including .zip.' },
  requiredFilename: { label: 'Filename', example: 'README.md', help: 'Use the filename without its folder path. It can appear anywhere in the ZIP.' },
  requiredExtension: { label: 'File extension', example: '.pdf', help: 'Use this when the brief asks for at least one file of a specific type.' },
  minCount: { label: 'File extension', example: '.cpp', help: 'All files with this extension count, including those in folders.' },
  maxCount: { label: 'File extension', example: '.cpp', help: 'All files with this extension count, including those in folders.' },
  maxArchiveSize: { label: 'Maximum size in MB', example: '10', help: 'Use decimal megabytes. 1 MB equals 1,000,000 bytes.' },
  forbiddenExtension: { label: 'File extension', example: '.exe', help: 'Flags files with this extension anywhere in the archive.' },
  requiredFolder: { label: 'Folder path', example: 'project/src', help: 'Start at the top level of the ZIP and use / between folder names.' },
}

export function RuleEditor({ rule, adding = false, excerpt, pdfSource = rule?.pdfSource, onClose, onSave }: {
  rule?: Rule
  adding?: boolean
  excerpt?: string
  pdfSource?: PdfSource
  onClose: () => void
  onSave: (rule: Rule) => string | undefined
}) {
  const [draft, setDraft] = useState(() => rule ? draftFromRule(rule) : emptyDraft)
  const [errors, setErrors] = useState<{ value?: string; limit?: string; rule?: string }>({})
  const valueRef = useRef<HTMLInputElement>(null)
  const limitRef = useRef<HTMLInputElement>(null)
  const field = fieldDetails[draft.kind]
  const count = draft.kind === 'minCount' || draft.kind === 'maxCount'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = parseRule(draft, rule?.id ?? crypto.randomUUID(), pdfSource ? 'pdf' : rule?.source)
    if (result.errors) {
      setErrors(result.errors)
      if (result.errors.value) valueRef.current?.focus()
      else limitRef.current?.focus()
      return
    }
    const error = onSave(pdfSource ? { ...result.rule, pdfSource } : result.rule)
    if (error) setErrors({ rule: error })
  }

  return (
    <Dialog title={rule && !adding ? 'Edit requirement' : 'Add requirement'} subtitle="Choose a rule from your assignment brief and fill in its details." onClose={onClose}>
      <form className="rule-form" noValidate onSubmit={submit}>
        <div className="dialog-body form-fields">
          {pdfSource && <div className="pdf-editor-source">
            <p className="field-help">{pdfSource.filename} · Page {pdfSource.page}</p>
            {excerpt && <blockquote>{excerpt}</blockquote>}
          </div>}
          <div className="form-field">
            <label htmlFor="rule-type">Requirement type</label>
            <select id="rule-type" data-initial-focus value={draft.kind} onChange={(event) => {
              setDraft({ ...emptyDraft, severity: draft.severity, kind: event.target.value as RuleKind })
              setErrors({})
            }}>
              {ruleKinds.map((kind) => <option key={kind} value={kind}>{ruleLabels[kind]}</option>)}
            </select>
          </div>
          {field && (
            <div className={count ? 'field-grid' : undefined}>
              <div className="form-field">
                <label htmlFor="rule-value">{field.label}</label>
                <input id="rule-value" ref={valueRef} required value={draft.value} placeholder={field.example}
                  spellCheck={false} autoComplete="off" inputMode={draft.kind === 'maxArchiveSize' ? 'decimal' : 'text'}
                  aria-invalid={Boolean(errors.value)} aria-describedby={errors.value ? 'value-help value-error' : 'value-help'}
                  onChange={(event) => { setDraft({ ...draft, value: event.target.value }); setErrors({ ...errors, value: undefined, rule: undefined }) }} />
                <p id="value-help" className="field-help">{field.help}</p>
                {errors.value && <p id="value-error" className="field-error" role="alert">{errors.value}</p>}
              </div>
              {count && (
                <div className="form-field">
                  <label htmlFor="rule-count">{draft.kind === 'minCount' ? 'Minimum files' : 'Maximum files'}</label>
                  <input id="rule-count" ref={limitRef} required value={draft.limit} inputMode="numeric" placeholder={draft.kind === 'minCount' ? '3' : '5'}
                    aria-invalid={Boolean(errors.limit)} aria-describedby={errors.limit ? 'count-help count-error' : 'count-help'}
                    onChange={(event) => { setDraft({ ...draft, limit: event.target.value }); setErrors({ ...errors, limit: undefined, rule: undefined }) }} />
                  <p id="count-help" className="field-help">Use a whole number, including zero.</p>
                  {errors.limit && <p id="count-error" className="field-error" role="alert">{errors.limit}</p>}
                </div>
              )}
            </div>
          )}
          {!field && <p className="field-help">{draft.kind === 'emptyFiles' ? 'Flags any file with a size of zero bytes.' : 'Flags files with identical contents, even if the names differ.'}</p>}
          <div className="form-field">
            <label htmlFor="rule-severity">Priority</label>
            <select id="rule-severity" value={draft.severity} aria-describedby="severity-help"
              onChange={(event) => setDraft({ ...draft, severity: event.target.value as Severity })}>
              <option value="error">Required</option>
              <option value="warning">Advisory</option>
            </select>
            <p id="severity-help" className="field-help">Choose Required for rules your submission must meet. Choose Advisory for checks you want to review.</p>
          </div>
          {errors.rule && <p className="field-error form-error" role="alert">{errors.rule}</p>}
        </div>
        <div className="dialog-actions actions">
          <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="button button-primary">{rule && !adding ? 'Save changes' : 'Add requirement'}</button>
        </div>
      </form>
    </Dialog>
  )
}
