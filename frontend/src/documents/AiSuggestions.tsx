import { useEffect, useMemo, useRef, useState } from 'react'
import { RuleEditor } from '../requirements/RuleEditor'
import { describeRule } from '../requirements/rules'
import type { PdfSource, Rule } from '../requirements/rules'
import { aiSource, createAiPrompt, flagAiConflicts, importAiSuggestions, maxAiInputBytes, maxAiOutputBytes } from './aiImport'
import type { ExtractedDocument } from './documentApi'
import type { Instruction } from './suggestions'

export function AiSuggestions({ document, rules, onSave }: {
  document: ExtractedDocument; rules: readonly Rule[]; onSave: (rule: Rule) => string | undefined
}) {
  const [source] = useState(() => aiSource(crypto.randomUUID(), document.pages))
  const [prompt, setPrompt] = useState('')
  const [json, setJson] = useState('')
  const [available, setAvailable] = useState<boolean>()
  const [consented, setConsented] = useState(false)
  const [access, setAccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const [status, setStatus] = useState('')
  const [items, setItems] = useState<Instruction[] | null>(null)
  const [reviewed, setReviewed] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<{ item: Instruction; pdfSource: PdfSource; rule?: Rule }>()
  const promptField = useRef<HTMLTextAreaElement>(null)
  const active = useRef<AbortController | null>(null)
  const fileVersion = useRef(0)
  const review = useMemo(() => flagAiConflicts(items ?? [], rules), [items, rules])
  const sourceBytes = new TextEncoder().encode(JSON.stringify(source)).byteLength
  const canAnalyze = source.pages.length > 0 && sourceBytes <= maxAiInputBytes

  useEffect(() => {
    const controller = new AbortController()
    void fetch('/api/documents/ai/status', { signal: controller.signal }).then(async response => {
      const data = response.ok ? await response.json() : null
      if (!controller.signal.aborted) setAvailable(data?.available === true)
    }).catch(() => { if (!controller.signal.aborted) setAvailable(false) })
    return () => {
      controller.abort()
      active.current?.abort()
      fileVersion.current += 1
    }
  }, [])

  function load(text: string) {
    setItems(null)
    setReviewed({})
    setStatus('')
    setIssue('')
    try { setItems(importAiSuggestions(text, source)) }
    catch (error) { setIssue(error instanceof Error ? error.message : 'The AI response could not be imported.') }
  }

  async function requestDirect() {
    const controller = new AbortController()
    active.current?.abort()
    active.current = controller
    fileVersion.current += 1
    setBusy(true)
    setIssue('')
    setStatus('')
    setItems(null)
    setReviewed({})
    setAccess('')
    setConsented(false)
    try {
      const response = await fetch('/api/documents/ai/extract', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + access },
        body: JSON.stringify({ source, consent: consented }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(typeof data?.message === 'string' ? data.message : 'Direct AI analysis failed. You can still import JSON.')
      }
      const text = await response.text()
      if (!controller.signal.aborted) load(text)
    } catch (error) {
      if (!controller.signal.aborted) setIssue(error instanceof TypeError ? 'The AI endpoint could not be reached.'
        : error instanceof Error ? error.message : 'Direct AI analysis failed.')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  function save(item: Instruction, rule: Rule) {
    const message = onSave(rule)
    if (message) { setIssue(message); return message }
    setIssue('')
    setReviewed(previous => ({ ...previous, [item.id]: 'Added to checklist' }))
    setEditing(undefined)
  }

  function reference(item: Instruction): PdfSource {
    return { filename: document.filename, page: item.page, method: item.rule ? 'ai' : 'manual' }
  }

  function attachSource(item: Instruction, rule: Rule): Rule {
    return { ...rule, id: crypto.randomUUID(), source: 'pdf', pdfSource: reference(item) }
  }

  return <details className="pdf-disclosure ai-panel">
    <summary>Optional AI-assisted extraction</summary>
    <div className="ai-body">
      <p className="field-help">AI suggestions need human review. Matching a source excerpt only confirms that the text appears on the cited page.</p>
      {!canAnalyze && <p className="field-help">{source.pages.length
        ? 'The extracted text exceeds the 48 KiB AI input limit. Use the pattern suggestions or add rules manually.'
        : 'This PDF has no readable text for AI analysis.'}</p>}
      {canAnalyze && <>
        <h4>Copy a prompt and import JSON</h4>
        <p className="field-help">Review the prompt before sharing it. Pasting it into an external AI service shares the extracted assignment text under that service’s policies.</p>
        <button type="button" className="button button-secondary" onClick={() => setPrompt(createAiPrompt(source))}>Generate extraction prompt</button>
        {prompt && <div className="ai-fields">
          <label htmlFor="ai-prompt">Extraction prompt</label>
          <textarea id="ai-prompt" ref={promptField} rows={6} value={prompt} readOnly />
          <button type="button" className="button button-secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(prompt); setStatus('Prompt copied.') }
            catch {
              promptField.current?.focus()
              promptField.current?.select()
              setStatus('Copy the selected prompt text manually.')
            }
          }}>Copy prompt</button>
        </div>}
        <div className="ai-fields">
          <label htmlFor="ai-json">Returned JSON</label>
          <textarea id="ai-json" rows={4} value={json} maxLength={maxAiOutputBytes} disabled={busy} onChange={event => {
            fileVersion.current += 1
            setJson(event.target.value)
          }} />
          <div className="actions">
            <button type="button" className="button button-secondary" disabled={busy || !json.trim()} onClick={() => {
              fileVersion.current += 1; load(json)
            }}>Review pasted JSON</button>
            <label className="button button-secondary ai-file">Import JSON file <input className="sr-only" type="file" aria-label="Import JSON file" accept=".json,application/json" disabled={busy} onChange={async event => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!file) return
              const revision = ++fileVersion.current
              if (file.size > maxAiOutputBytes) {
                setItems(null); setIssue('AI JSON exceeds the 64 KiB import limit.'); return
              }
              try {
                const text = await file.text()
                if (fileVersion.current === revision) { setJson(text); load(text) }
              } catch { if (fileVersion.current === revision) setIssue('The JSON file could not be read.') }
            }} /></label>
          </div>
        </div>
      </>}
      <h4>Direct AI analysis</h4>
      {available !== true && <p className="field-help" role="status">{available === undefined
        ? 'Checking direct AI availability…' : 'Direct AI analysis is unavailable. Prompt and JSON import require no key.'}</p>}
      {available === true && canAnalyze && <div className="ai-fields">
        <label><input type="checkbox" checked={consented} onChange={event => setConsented(event.target.checked)} /> Allow SubmitCheck to send the extracted page text to OpenAI for this request.</label>
        <label htmlFor="ai-access">Access code from the server operator</label>
        <input id="ai-access" type="password" value={access} autoComplete="off" maxLength={256} onChange={event => setAccess(event.target.value)} />
        <div className="actions">
          <button className="button button-secondary" type="button" disabled={!consented || !access || busy} onClick={() => void requestDirect()}>Analyze with OpenAI</button>
          {busy && <button className="button button-quiet" type="button" onClick={() => { active.current?.abort(); setBusy(false) }}>Cancel AI analysis</button>}
        </div>
        {busy && <p className="field-help" role="status">Analyzing the extracted text…</p>}
      </div>}
      {issue && <p className="field-error" role="alert">{issue}</p>}
      {status && <p role="status">{status}</p>}
      {items && <div className="pdf-suggestions">
        <h4>Review AI-generated suggestions</h4>
        <p className="field-help">Compare each proposed rule to its source. Unresolved instructions stay available for manual review.</p>
        {items.length === 0 && <p role="status">The response contains no suggestions or unresolved instructions.</p>}
        {review.map(item => <article className="pdf-suggestion" key={item.id}>
          <h5>{item.rule ? item.rule.label + ' · ' + describeRule(item.rule) : 'Unresolved instruction'}</h5>
          <blockquote>{item.excerpt}</blockquote>
          <p className="field-help">Page {item.page} · {item.explanation}</p>
          {item.rule && item.needsClarification && !reviewed[item.id] &&
            <p className="field-error">Possible duplicate or conflict. Review with the checklist or edit before adding.</p>}
          {reviewed[item.id] ? <p className="pdf-reviewed" role="status">{reviewed[item.id]}</p> : <div className="actions">
            {item.rule && !item.needsClarification && <button className="button button-primary" type="button"
              onClick={() => save(item, attachSource(item, item.rule!))}>Accept AI suggestion</button>}
            <button className="button button-secondary" type="button" onClick={() => setEditing({
              item, pdfSource: reference(item), rule: item.rule ? attachSource(item, item.rule) : undefined,
            })}>{item.rule ? 'Edit AI suggestion' : 'Add a manual rule'}</button>
            <button className="button button-quiet" type="button" onClick={() =>
              setReviewed(previous => ({ ...previous, [item.id]: 'Dismissed' }))}>Dismiss AI suggestion</button>
          </div>}
        </article>)}
      </div>}
      {editing && <RuleEditor adding rule={editing.rule} pdfSource={editing.pdfSource} excerpt={editing.item.excerpt}
        onClose={() => setEditing(undefined)} onSave={rule => save(editing.item, rule)} />}
    </div>
  </details>
}
