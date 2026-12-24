export async function checkApiHealth(signal: AbortSignal): Promise<void> {
  const response = await fetch('/api/health', { signal, cache: 'no-store' })

  if (!response.ok) {
    throw new Error(`Health check returned HTTP ${response.status}.`)
  }

  const body: { status?: unknown } | null = await response.json()
  if (body?.status !== 'ok') {
    throw new Error('Health check returned an unexpected status.')
  }
}
