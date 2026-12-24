import { useEffect, useState } from 'react'
import { checkApiHealth } from '../apiHealth'

const messages = {
  checking: 'Checking API…',
  connected: 'Connected to the SubmitCheck API.',
  unavailable: 'API unavailable',
}

export function ApiStatus() {
  const [status, setStatus] = useState<keyof typeof messages>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void checkApiHealth(controller.signal).then(
      () => { if (!controller.signal.aborted) setStatus('connected') },
      () => { if (!controller.signal.aborted) setStatus('unavailable') },
    )
    return () => controller.abort()
  }, [attempt])

  return (
    <div className="api-status">
      <span className="status-dot" data-status={status} aria-hidden="true" />
      <span role="status">{messages[status]}</span>
      {status === 'unavailable' && (
        <button className="text-button" type="button" onClick={() => {
          setStatus('checking')
          setAttempt((previous) => previous + 1)
        }}>Retry API connection</button>
      )}
    </div>
  )
}
