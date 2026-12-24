import { ArrowLeft, ArrowRight, FileArchive, LoaderCircle, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ArchiveExplorer } from './ArchiveExplorer'
import { formatBytes } from './archiveApi'
import type { useArchiveSession } from './useArchiveSession'
import './archives.css'

export function Submission({ session, onBack, onValidate }: {
  session: ReturnType<typeof useArchiveSession>; onBack: () => void; onValidate: () => void
}) {
  const { upload, limit, select, remove, retryLimit } = session
  const input = useRef<HTMLInputElement>(null)
  const browse = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const dragDepth = useRef(0)
  const [dragging, setDragging] = useState(false)
  const available = limit.status === 'ready' && upload.status !== 'processing'

  useEffect(() => { heading.current?.focus() }, [])

  function clearUpload() {
    remove()
    requestAnimationFrame(() => browse.current?.focus())
  }

  return (
    <section className="requirements-panel submission-panel" aria-labelledby="submission-title">
      <div className="panel-heading">
        <div>
          <h2 id="submission-title" ref={heading} tabIndex={-1}>Submission</h2>
          <p>{upload.status === 'inspected' ? 'Review the archive or run your confirmed checklist.' : 'Choose one ZIP to start inspection.'}</p>
        </div>
        <button className="button button-secondary" type="button" onClick={onBack}><ArrowLeft size={17} aria-hidden="true" /> Back to requirements</button>
      </div>
      <div className="submission-body">
        <input type="file" accept=".zip,application/zip,application/x-zip-compressed" ref={input} hidden aria-label="ZIP file"
          onChange={event => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            void select(files)
          }} />

        {upload.status === 'inspected' ? (
          <>
            <div className="submission-archive-actions">
              <div className="actions submission-file-actions">
                <button className="button button-secondary" disabled={!available} type="button" onClick={() => input.current?.click()}><Upload size={17} aria-hidden="true" /> Replace archive</button>
                <button className="button button-quiet" type="button" onClick={clearUpload}><Trash2 size={17} aria-hidden="true" /> Remove archive</button>
              </div>
              <button className="button button-primary" type="button" onClick={onValidate}>Run validation <ArrowRight size={17} aria-hidden="true" /></button>
            </div>
            <p className="sr-only" role="status">Inspection complete.</p>
            <ArchiveExplorer archive={upload.archive} />
          </>
        ) : upload.status === 'processing' ? (
          <div className="submission-drop">
            <LoaderCircle className="animate-spin motion-reduce:animate-none" size={30} aria-hidden="true" />
            <p role="status"><strong>Uploading and inspecting ZIP…</strong><br />{upload.name}</p>
            <button className="button button-secondary" type="button" onClick={clearUpload}>Cancel inspection</button>
          </div>
        ) : (
          <div className={`submission-drop${dragging ? ' submission-drop-active' : ''}`}
            onDragEnter={event => { event.preventDefault(); dragDepth.current++; setDragging(available) }}
            onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = available ? 'copy' : 'none' }}
            onDragLeave={event => { event.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false) }}
            onDrop={event => {
              event.preventDefault()
              dragDepth.current = 0
              setDragging(false)
              if (available) void select(Array.from(event.dataTransfer.files))
            }}>
            <span className="icon-tile"><FileArchive size={24} aria-hidden="true" /></span>
            <h3>Drop a ZIP archive here</h3>
            <p>{limit.status === 'ready' ? `One .zip file up to ${formatBytes(limit.bytes)}` : 'One .zip file'}</p>
            <button ref={browse} className="button button-primary" disabled={!available} type="button" onClick={() => input.current?.click()}><Upload size={17} aria-hidden="true" /> Browse files</button>
          </div>
        )}

        {limit.status === 'loading' && <p className="submission-message" role="status">Loading the ZIP upload limit…</p>}
        {limit.status === 'unavailable' && <div className="submission-message" role="status">
          The upload limit could not be loaded. <button className="text-button" type="button" onClick={retryLimit}>Retry connection</button>
        </div>}
        {upload.status === 'failed' && <div className="upload-error">
          <p role="alert">{upload.message}</p>
          <div className="actions">
            {upload.file && <button className="button button-secondary" disabled={!available} type="button" onClick={() => upload.file && void select([upload.file])}>Retry inspection</button>}
            <button className="text-button" type="button" onClick={clearUpload}>Dismiss error</button>
          </div>
        </div>}
      </div>
      <div className="submission-privacy"><ShieldCheck size={18} aria-hidden="true" />
        <p>Your ZIP is sent to the application server for temporary inspection. Uploaded programs are never run. Refreshing clears the inspection from this workspace.</p>
      </div>
    </section>
  )
}
