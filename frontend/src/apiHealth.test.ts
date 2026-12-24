import { afterEach, expect, test, vi } from 'vitest'
import { checkApiHealth } from './apiHealth'

afterEach(() => vi.unstubAllGlobals())

test('requests the local health endpoint and accepts an ok response', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: 'ok' }))
  vi.stubGlobal('fetch', fetchMock)
  const { signal } = new AbortController()

  await expect(checkApiHealth(signal)).resolves.toBeUndefined()
  expect(fetchMock).toHaveBeenCalledWith('/api/health', { signal, cache: 'no-store' })
})

test('rejects an unsuccessful HTTP response', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })))

  await expect(checkApiHealth(new AbortController().signal)).rejects.toThrow('HTTP 503')
})

test('rejects an unexpected health response', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'unavailable' })))

  await expect(checkApiHealth(new AbortController().signal)).rejects.toThrow('unexpected status')
})
