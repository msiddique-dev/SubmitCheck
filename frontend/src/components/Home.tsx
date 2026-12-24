import {
  ArrowRight, BookOpen, Check, ClipboardList, FileCode, FileText, FileWarning,
  FileArchive, Folder, HardDrive, ListChecks, LockKeyhole, PencilLine, ShieldCheck, Upload,
} from 'lucide-react'

const steps = [
  { title: 'Define your requirements', detail: 'Add the submission rules from your assignment brief, then review and confirm them.', icon: PencilLine, ready: true },
  { title: 'Add your submission', detail: 'Upload your ZIP to inspect the folder structure, filenames, and sizes.', icon: Upload, ready: false },
  { title: 'Review potential issues', detail: 'Compare the archive against your confirmed rules and see what needs a fix.', icon: ListChecks, ready: false },
]

const checkGroups = [
  { title: 'Names and structure', detail: 'Exact ZIP name, required filenames, and required folders.', icon: Folder },
  { title: 'Formats and limits', detail: 'Required or forbidden extensions, file counts by extension, and maximum ZIP size.', icon: HardDrive },
  { title: 'File quality', detail: 'Empty files and files with identical contents.', icon: FileWarning },
]

function SubmissionPreview() {
  return (
    <figure className="preview" aria-label="Example submission inspection">
      <figcaption className="preview-caption">
        <span><span className="preview-dot" /> Submission inspection</span>
        <span className="preview-tag">Example only</span>
      </figcaption>
      <div className="preview-sheet">
        <div className="preview-file">
          <span className="icon-tile"><FileArchive size={22} aria-hidden="true" /></span>
          <div><strong>23F-1234_A4.zip</strong><span>Data Structures · Assignment 4</span></div>
        </div>
        <div className="preview-body">
          <div className="preview-column">
            <h2>Archive contents</h2>
            <ul className="file-tree">
              <li><Folder /> src/</li>
              <li className="tree-child"><FileCode /> heap.cpp</li>
              <li className="tree-child"><FileCode /> priority_queue.cpp</li>
              <li className="tree-child"><FileCode /> tests.cpp</li>
              <li><FileText /> README.md</li>
            </ul>
          </div>
          <div className="preview-column preview-checks">
            <h2>Example checks</h2>
            <ul>
              <li><Check className="preview-pass" aria-label="Passed" /> ZIP name matches</li>
              <li><Check className="preview-pass" aria-label="Passed" /> 3 C++ files found</li>
              <li><FileWarning className="preview-warn" aria-label="Issue" /> PDF report missing</li>
            </ul>
          </div>
        </div>
        <div className="preview-note"><BookOpen size={15} aria-hidden="true" /> Fictional assignment · ZIP inspection is upcoming</div>
      </div>
    </figure>
  )
}

export function Home({ workspaceHash, sampleHash }: { workspaceHash: string; sampleHash: string }) {
  return (
    <main id="content" tabIndex={-1}>
      <section className="hero shell" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="category"><ClipboardList size={15} aria-hidden="true" /> Assignment submission checker</p>
          <h1 id="hero-title">Check before<br className="hero-break" /> you submit.</h1>
          <p className="hero-description">Catch missing files, incorrect filenames and submission format issues before you upload your assignment.</p>
          <div className="actions hero-actions">
            <a className="button button-primary" href={workspaceHash}>Start checking <ArrowRight size={17} aria-hidden="true" /></a>
            <a className="button button-secondary" href={sampleHash}>Try sample requirements</a>
          </div>
          <p className="hero-note"><span className="status-dot" data-status="connected" aria-hidden="true" /> Manual requirements editor available</p>
        </div>
        <SubmissionPreview />
      </section>

      <section className="home-section white-section" id="how-it-works" aria-labelledby="steps-title">
        <div className="shell">
          <h2 id="steps-title">How it works</h2>
          <ol className="home-grid steps-list">
            {steps.map(({ title, detail, icon: Icon, ready }, index) => (
              <li key={title} className="step-card">
                <div className="step-card-top"><span className="icon-tile"><Icon size={19} aria-hidden="true" /></span><span className={ready ? 'badge badge-available' : 'badge'}>{ready ? 'Available now' : 'Upcoming'}</span></div>
                <h3>{index + 1}. {title}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="home-section shell" id="supported-checks" aria-labelledby="checks-title">
        <h2 id="checks-title">Supported checks</h2>
        <p className="section-intro">You can define these requirements now. Running them against a ZIP is planned.</p>
        <ul className="home-grid checks-list">
          {checkGroups.map(({ title, detail, icon: Icon }) => (
            <li key={title} className="check-group">
              <Icon size={22} aria-hidden="true" /><div><h3>{title}</h3><p>{detail}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-section white-section" id="privacy" aria-labelledby="privacy-title">
        <div className="shell privacy-panel">
          <span className="icon-tile privacy-icon"><ShieldCheck size={24} aria-hidden="true" /></span>
          <div><h2 id="privacy-title">Privacy</h2><p>Requirement drafts are saved in this browser. You can clear them in the workspace. This version does not upload or store assignment documents or ZIP files.</p></div>
          <span className="privacy-local"><LockKeyhole size={16} aria-hidden="true" /> Saved on this device</span>
        </div>
      </section>
    </main>
  )
}
