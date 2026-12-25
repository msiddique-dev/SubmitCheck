// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { readRequirements, sampleRequirements, writeRequirements } from '../requirements/requirementState'
import type { ExtractedDocument } from './documentApi'

function documentResponse(filename: string, text: string) {
  return Response.json({ filename, status: 'extracted', sizeBytes: 100, pageCount: 1,
    pages: [{ number: 1, text }], warnings: [] } satisfies ExtractedDocument)
}

let host: HTMLDivElement
let root: Root
const extract = vi.fn<(signal: AbortSignal) => Promise<Response>>()

beforeAll(() => {
  // This test exercises checklist behavior. Chrome covers native dialog focus and layout.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } },
  })
})

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    if (url.endsWith('/documents/limits')) return Response.json({ maxPdfBytes: 10 * 1024 ** 2 })
    if (url.endsWith('/documents/extract')) return extract(options.signal)
    return Response.json({ status: 'ok' })
  }))
  extract.mockReset()
  window.history.replaceState(null, '', '/#/requirements')
  localStorage.clear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function click(name: string, scope: ParentNode = host) {
  const button = [...scope.querySelectorAll('button')].find(item => item.textContent?.trim() === name)
  expect(button, name).toBeDefined()
  await act(async () => button!.click())
}

async function select(name: string) {
  const input = host.querySelector<HTMLInputElement>('input[aria-label="Assignment PDF"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [new File(['%PDF fixture'], name)] })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
}

async function render() {
  await act(async () => root.render(<StrictMode><App /></StrictMode>))
  await click('Upload PDF')
}

test('accepts and dismisses manually, edits a PDF rule and requires checklist confirmation', async () => {
  extract.mockResolvedValueOnce(documentResponse('fictional.pdf', 'Include README.md.\nNo duplicate files.'))
  await render()
  await select('fictional.pdf')
  expect(readRequirements().state.rules).toEqual([])
  await click('Accept suggestion')
  await click('Dismiss suggestion', host.querySelectorAll('.pdf-suggestion')[1])
  expect(readRequirements().state.rules[0].pdfSource).toEqual({ filename: 'fictional.pdf', page: 1 })
  expect(readRequirements().state.confirmed).toBe(false)
  const edit = host.querySelector<HTMLButtonElement>('button[aria-label="Edit required filename README.md"]')!
  await act(async () => edit.click())
  const field = host.querySelector<HTMLInputElement>('#rule-value')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'notes.md')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('Save changes', host.querySelector('dialog')!)
  expect(readRequirements().state.rules[0]).toMatchObject({ config: { filename: 'notes.md' }, pdfSource: { page: 1 } })
  await click('Review and confirm')
  expect(readRequirements().state.confirmed).toBe(false)
  await click('Confirm requirements')
  expect(readRequirements().state.confirmed).toBe(true)
})

test('replacement clears earlier PDF rules but preserves other rules', async () => {
  const existing = sampleRequirements().rules[0]
  writeRequirements({ rules: [{ ...existing, source: 'manual' }], confirmed: false })
  extract.mockResolvedValueOnce(documentResponse('first.pdf', 'Include README.md.'))
    .mockResolvedValueOnce(documentResponse('replacement.pdf', 'No empty files.'))
  await render()
  await select('first.pdf')
  await click('Accept suggestion')
  await select('replacement.pdf')
  await click('Keep current PDF rules')
  expect(readRequirements().state.rules).toHaveLength(2)
  await select('replacement.pdf')
  await click('Replace and clear PDF rules')
  expect(host.textContent).not.toContain('first.pdf')
  expect(readRequirements().state.rules.map(rule => rule.source)).toEqual(['manual'])
  await click('Accept suggestion')
  expect(readRequirements().state.rules[1].pdfSource?.filename).toBe('replacement.pdf')
})

test('cancel aborts extraction and stale responses cannot replace a newer document', async () => {
  let finish!: (response: Response) => void
  extract.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    .mockResolvedValueOnce(documentResponse('current.pdf', 'No empty files.'))
  await render()
  await select('old.pdf')
  await click('Cancel PDF extraction')
  expect(extract.mock.calls[0][0].aborted).toBe(true)
  await select('current.pdf')
  await act(async () => finish(documentResponse('old.pdf', 'Include README.md.')))
  expect(host.textContent).toContain('current.pdf')
  expect(host.textContent).not.toContain('old.pdf')
  expect(readRequirements().state.rules).toHaveLength(0)
})
