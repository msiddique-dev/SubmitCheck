import { ArrowRight } from 'lucide-react'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { ApiStatus } from './components/ApiStatus'
import { Home } from './components/Home'
import { Workspace } from './requirements/Workspace'

const workspaceHash = '#/requirements'
const sampleHash = '#/requirements/sample'
const submissionHash = '#/submission'
const validationHash = '#/validation'
const resultsHash = '#/results'

function subscribeToHash(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

export default function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash)
  const submission = hash === submissionHash
  const validation = hash === validationHash
  const results = hash === resultsHash
  const workspace = hash === workspaceHash || hash === sampleHash || submission || validation || results
  const previousPage = useRef(workspace)

  useEffect(() => {
    document.title = results ? 'Results | SubmitCheck' : validation ? 'Validation | SubmitCheck' : submission ? 'Submission | SubmitCheck' : workspace ? 'Requirements | SubmitCheck' : 'SubmitCheck'
    if (previousPage.current === workspace) return
    previousPage.current = workspace
    if (!workspace && window.location.hash && window.location.hash !== '#') return
    window.scrollTo(0, 0)
    document.getElementById('content')?.focus({ preventScroll: true })
  }, [workspace, submission, validation, results])

  return (
    <div className="site">
      <a className="skip-link" href="#content" onClick={(event) => {
        event.preventDefault()
        document.getElementById('content')?.focus()
      }}>Skip to content</a>
      <header className={workspace ? 'site-header workspace-header' : 'site-header'}>
        <div className="shell header-inner">
          <a className="brand" href="#" aria-label="SubmitCheck home">
            <img src="/submitcheck.svg" width="34" height="34" alt="" />
            SubmitCheck
          </a>
          {!workspace && (
            <>
              <nav className="site-nav" aria-label="Main navigation">
                <a href="#how-it-works">How it works</a>
                <a href="#supported-checks">Supported checks</a>
                <a href="#privacy">Privacy</a>
              </nav>
              <a className="button button-primary header-action" href={workspaceHash}>
                Start checking <ArrowRight size={16} aria-hidden="true" />
              </a>
            </>
          )}
        </div>
      </header>
      {workspace
        ? <Workspace sampleRequested={hash === sampleHash} workspaceHash={workspaceHash}
            submissionRequested={submission} submissionHash={submissionHash}
            validationRequested={validation} validationHash={validationHash} resultsRequested={results} resultsHash={resultsHash} />
        : <Home workspaceHash={workspaceHash} sampleHash={sampleHash} />}
      <footer className="site-footer">
        <div className="shell footer-inner">
          <a className="brand footer-brand" href="#">
            <img src="/submitcheck.svg" width="27" height="27" alt="" />
            SubmitCheck
          </a>
          {import.meta.env.DEV && <ApiStatus />}
        </div>
      </footer>
    </div>
  )
}
