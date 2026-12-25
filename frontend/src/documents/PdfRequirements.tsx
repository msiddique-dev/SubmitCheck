import { FileText, LoaderCircle, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatBytes } from '../archives/archiveApi'
import { Dialog } from '../components/Dialog'
import { RuleEditor } from '../requirements/RuleEditor'
import { describeRule } from '../requirements/rules'
import type { PdfSource, Rule } from '../requirements/rules'
import { extractPdf, getPdfLimit } from './documentApi'
import type { ExtractedDocument } from './documentApi'
import { suggestRequirements } from './suggestions'
import type { Instruction } from './suggestions'
import { AiSuggestions } from './AiSuggestions'
import './documents.css'

type UploadState = { status: 'idle' } | { status: 'processing'; filename: string } |
  { status: 'ready'; document: ExtractedDocument } | { status: 'error'; message: string }

export function PdfRequirements({ rules, hasPdfRules, removePdfRules, onSave }: {
  rules: readonly Rule[]; hasPdfRules: boolean; removePdfRules: () => void; onSave: (rule: Rule) => string | undefined
}) {
  const [opened, setOpened] = useState(false)
  const [limit, setLimit] = useState<number | 'unavailable' | null>(null)
  const [limitAttempt, setLimitAttempt] = useState(0)
  const [upload, setUpload] = useState<UploadState>({ status: 'idle' })
  const [reviewed, setReviewed] = useState<Record<string, 'added' | 'dismissed'>>({})
  const [issue, setIssue] = useState<{ id: string; message: string }>()
  const [editing, setEditing] = useState<{ item: Instruction; pdfSource: PdfSource; rule?: Rule }>()
  const [replacement, setReplacement] = useState<File>()
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!opened) return
    const controller = new AbortController()
    void getPdfLimit(controller.signal).then(bytes => {
      if (!controller.signal.aborted) setLimit(bytes)
    }).catch(() => {
      if (!controller.signal.aborted) setLimit('unavailable')
    })
    return () => controller.abort()
  }, [opened, limitAttempt])
  useEffect(() => () => request.current?.abort(), [])

  const document = upload.status === 'ready' ? upload.document : undefined
  const suggestions = useMemo(() => document ? suggestRequirements(document.pages) : undefined, [document])

  async function uploadFile(file: File) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setIssue(undefined)
    setReviewed({})
    setUpload({ status: 'processing', filename: file.name })
    try {
      const extracted = await extractPdf(file, controller.signal)
      if (request.current === controller) setUpload({ status: 'ready', document: extracted })
    } catch (error) {
      if (request.current === controller) setUpload({ status: 'error', message: error instanceof TypeError
        ? 'The PDF service could not be reached. Check the connection and retry.'
        : error instanceof Error ? error.message : 'The PDF could not be read.' })
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  function select(file: File) {
    if (typeof limit !== 'number') return
    const error = !/^[\s\S]+\.pdf$/i.test(file.name) ? 'Choose a file ending in .pdf.'
      : file.size === 0 ? 'The selected PDF is empty.' : file.size > limit ? `Choose a PDF up to ${formatBytes(limit)}.` : undefined
    if (error) { setIssue({ id: 'file', message: error }); return }
    if (hasPdfRules) setReplacement(file)
    else void uploadFile(file)
  }

  function createRule(item: Instruction): Rule | undefined {
    if (!document || !item.rule) return
    return { ...item.rule, id: crypto.randomUUID(), source: 'pdf',
      pdfSource: { filename: document.filename, page: item.page, method: 'pattern' } }
  }

  function accept(id: string, rule: Rule) {
    const message = onSave(rule)
    if (message) { setIssue({ id, message }); return message }
    setReviewed(current => ({ ...current, [id]: 'added' }))
    setIssue(undefined)
    setEditing(undefined)
  }

  return <section className="pdf-requirements" aria-labelledby="pdf-title">
    <div className="pdf-heading">
      <span className="icon-tile"><FileText size={20} aria-hidden="true" /></span>
      <div><h3 id="pdf-title">Assignment instructions</h3><p>Upload a PDF for suggestions, or add your requirements manually.</p></div>
      {!opened && <button type="button" className="button button-secondary" onClick={() => setOpened(true)}><Upload size={16} aria-hidden="true" /> Upload PDF</button>}
    </div>
    {opened && <div className="pdf-body">
      <p className="field-help">PDFs are sent to the application server for temporary text extraction. Scanned pages need manual review. Accepted rules save the PDF name and source page in this browser.</p>
      <input ref={input} hidden type="file" accept=".pdf,application/pdf" aria-label="Assignment PDF" onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) select(file)
      }} />
      <div className="actions">
        <button className="button button-secondary" type="button" disabled={typeof limit !== 'number' || upload.status === 'processing'} onClick={() => input.current?.click()}>
          <Upload size={16} aria-hidden="true" /> {document || hasPdfRules ? 'Replace PDF' : 'Browse PDF files'}
        </button>
        {typeof limit === 'number' && <span className="field-help">One PDF up to {formatBytes(limit)}</span>}
        {limit === null && <span role="status">Loading upload limit…</span>}
        {limit === 'unavailable' && <button type="button" className="text-button" onClick={() => { setLimit(null); setLimitAttempt(n => n + 1) }}>Retry loading PDF upload</button>}
      </div>
      {issue?.id === 'file' && <p className="field-error" role="alert">{issue.message}</p>}
      {upload.status === 'error' && <p className="form-error field-error" role="alert">{upload.message}</p>}
      {upload.status === 'processing' && <div className="actions pdf-processing">
        <LoaderCircle className="animate-spin motion-reduce:animate-none" size={18} aria-hidden="true" /> <span role="status">Extracting text from {upload.filename}…</span>
        <button type="button" className="button button-secondary" onClick={() => {
          request.current?.abort(); request.current = null; setUpload({ status: 'idle' })
        }}>Cancel PDF extraction</button>
      </div>}
      {document && suggestions && <>
        <p className="pdf-meta"><strong>{document.filename}</strong> · {formatBytes(document.sizeBytes)} · {document.pageCount} {document.pageCount === 1 ? 'page' : 'pages'} · {document.status === 'extracted' ? 'Text extracted' : document.status === 'partial' ? 'Partial extraction' : 'No readable text'}</p>
        {document.warnings.length > 0 && <ul className="pdf-warnings">{document.warnings.map(warning => <li key={`${warning.code}-${warning.page}`}>
          {warning.page ? `Page ${warning.page} · ` : ''}{warning.message}
        </li>)}</ul>}
        {document.pages.length > 0 && <details className="pdf-disclosure"><summary>Extracted document text</summary>
          {document.pages.map(page => <div key={page.number}><h4>Page {page.number}</h4><pre>{page.text || 'No text available.'}</pre></div>)}
        </details>}
        <AiSuggestions document={document} rules={rules} onSave={onSave} />
        <div className="pdf-suggestions">
          <h4>Pattern-based suggested requirements</h4>
          <p className="field-help">Review each suggestion against the PDF, then confirm your checklist below.</p>
          {!suggestions.instructions.some(item => item.rule) && <p>No clear packaging requirements were found.</p>}
          {suggestions.instructions.filter(item => item.rule).map(item => <article className="pdf-suggestion" key={item.id}>
            <h5>{item.rule!.label} · {describeRule(item.rule!)}</h5>
            <blockquote>{item.excerpt}</blockquote>
            <p className="field-help">Page {item.page} · {item.explanation}</p>
            {reviewed[item.id] ? <p className="pdf-reviewed" role="status">{reviewed[item.id] === 'added' ? 'Added to checklist' : 'Dismissed'}</p> : <div className="actions">
              {!item.needsClarification && <button type="button" className="button button-primary" onClick={() => {
                const rule = createRule(item); if (rule) accept(item.id, rule)
              }}>Accept suggestion</button>}
              <button type="button" className="button button-secondary" onClick={() => {
                const rule = createRule(item); if (rule?.pdfSource) setEditing({ item, rule, pdfSource: rule.pdfSource })
              }}>{item.needsClarification ? 'Clarify in editor' : 'Edit suggestion'}</button>
              <button type="button" className="button button-quiet" onClick={() => setReviewed(current => ({ ...current, [item.id]: 'dismissed' }))}>Dismiss suggestion</button>
            </div>}
            {issue?.id === item.id && !reviewed[item.id] && <p className="field-error" role="alert">{issue.message}</p>}
          </article>)}
          {suggestions.instructions.some(item => !item.rule) && <details className="pdf-disclosure"><summary>Other instructions to review manually</summary>
            <ul>{suggestions.instructions.filter(item => !item.rule).map(item => <li key={item.id}><strong>Page {item.page}</strong><blockquote>{item.excerpt}</blockquote>
              {!reviewed[item.id] ? <button type="button" className="button button-secondary" onClick={() => setEditing({
                item, pdfSource: { filename: document.filename, page: item.page, method: 'manual' },
              })}>Add a rule from this line</button>
                : <p className="pdf-reviewed" role="status">Added to checklist</p>}
            </li>)}</ul>
          </details>}
          {suggestions.truncated && <p className="field-help">The review list is limited to 200 lines. Open the extracted text to read the remaining lines.</p>}
        </div>
      </>}
    </div>}
    {editing && <RuleEditor rule={editing.rule} adding pdfSource={editing.pdfSource} excerpt={editing.item.excerpt} onClose={() => setEditing(undefined)} onSave={rule => accept(editing.item.id, rule)} />}
    {replacement && <Dialog title="Replace assignment PDF?" subtitle="This clears requirements accepted from the previous PDF. Manual and sample requirements will stay in your checklist." onClose={() => setReplacement(undefined)}>
      <div className="dialog-actions actions"><button data-initial-focus type="button" className="button button-secondary" onClick={() => setReplacement(undefined)}>Keep current PDF rules</button>
        <button type="button" className="button button-primary" onClick={() => {
          removePdfRules(); setReplacement(undefined); void uploadFile(replacement)
        }}>Replace and clear PDF rules</button></div>
    </Dialog>}
  </section>
}
