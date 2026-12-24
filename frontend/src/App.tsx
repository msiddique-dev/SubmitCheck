import { ClipboardCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { checkApiHealth } from './apiHealth'

type Connection = 'checking' | 'connected' | 'unavailable'

const connectionMessage: Record<Connection, string> = {
  checking: 'Checking the API connection…',
  connected: 'Connected to the SubmitCheck API.',
  unavailable: 'The SubmitCheck API is unavailable. Start the API and try again.',
}

export default function App() {
  const [connection, setConnection] = useState<Connection>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function checkConnection() {
      try {
        await checkApiHealth(controller.signal)
        if (!controller.signal.aborted) setConnection('connected')
      } catch {
        if (!controller.signal.aborted) setConnection('unavailable')
      }
    }

    void checkConnection()
    return () => controller.abort()
  }, [attempt])

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-12 text-slate-900">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8">
        <ClipboardCheck aria-hidden="true" className="mb-4 size-8 text-indigo-600" />
        <h1 className="text-3xl font-semibold tracking-tight">SubmitCheck</h1>
        <p className="mt-2 text-slate-600">Check before you submit.</p>
        <p role="status" className="mt-6 border-t border-slate-200 pt-5 text-sm font-medium">
          {connectionMessage[connection]}
        </p>
        {connection === 'unavailable' && (
          <button
            type="button"
            className="mt-4 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            onClick={() => {
              setConnection('checking')
              setAttempt((previous) => previous + 1)
            }}
          >
            Retry connection
          </button>
        )}
      </section>
    </main>
  )
}
