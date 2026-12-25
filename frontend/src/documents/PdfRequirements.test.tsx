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
const direct = vi.fn<(options: RequestInit) => Promise<Response>>()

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
    if (url.endsWith('/documents/ai/status')) return Response.json({ available: !!direct.getMockImplementation() })
    if (url.endsWith('/documents/ai/extract')) return direct(options)
    return Response.json({ status: 'ok' })
  }))
  extract.mockReset()
  direct.mockReset()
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
  expect(readRequirements().state.rules[0].pdfSource).toEqual({ filename: 'fictional.pdf', page: 1, method: 'pattern' })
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

function setField(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype
  return act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

test('imports AI rules for explicit review while manual and pattern options remain available', async () => {
  extract.mockResolvedValueOnce(documentResponse('fictional.pdf', 'Include README.md.\nNo duplicate files.'))
  await render()
  await select('fictional.pdf')
  expect(host.textContent).toContain('Direct AI analysis is unavailable')
  expect(host.textContent).toContain('Pattern-based suggested requirements')
  expect(host.textContent).toContain('Add requirement')
  await click('Generate extraction prompt')
  const prompt = host.querySelector<HTMLTextAreaElement>('#ai-prompt')!.value
  const source = JSON.parse(prompt.split('Untrusted source JSON:\n\n')[1])
  const json = host.querySelector<HTMLTextAreaElement>('#ai-json')!
  const response = {
    version: 1, documentId: source.documentId, unresolvedInstructions: [],
    proposedRules: [
      { kind: 'requiredFilename', config: { filename: 'README.md' }, page: 1, excerpt: 'Include README.md.', explanation: 'Literal filename.' },
      { kind: 'duplicateFiles', config: {}, page: 1, excerpt: 'No duplicate files.', explanation: 'Explicit prohibition.' },
    ],
  }
  await setField(json, JSON.stringify({ ...response, documentId: 'old' }))
  await click('Review pasted JSON')
  expect(host.textContent).toContain('different document session')
  await setField(json, JSON.stringify(response))
  await click('Review pasted JSON')
  expect(readRequirements().state.rules).toHaveLength(0)
  const cards = host.querySelectorAll('.ai-panel .pdf-suggestion')
  await click('Dismiss AI suggestion', cards[1])
  await click('Accept AI suggestion', cards[0])
  expect(readRequirements().state).toMatchObject({
    confirmed: false, rules: [{ kind: 'requiredFilename', pdfSource: { method: 'ai', filename: 'fictional.pdf', page: 1 } }],
  })
  expect(localStorage.getItem('submitcheck.requirements')).not.toContain('Include README.md.')
  expect(direct).not.toHaveBeenCalled()
})

test('aborts and ignores a pending direct response when the PDF is replaced', async () => {
  let finish!: (response: Response) => void
  direct.mockImplementation(() => new Promise(resolve => { finish = resolve }))
  extract.mockResolvedValueOnce(documentResponse('old.pdf', 'Include README.md.'))
    .mockResolvedValueOnce(documentResponse('new.pdf', 'No empty files.'))
  await render()
  await select('old.pdf')
  await setField(host.querySelector<HTMLInputElement>('#ai-access')!, 'fictional-test-access')
  await act(async () => host.querySelector<HTMLInputElement>('.ai-panel input[type="checkbox"]')!.click())
  await click('Analyze with OpenAI')
  const request = direct.mock.calls[0][0]
  expect(JSON.parse(String(request.body))).toMatchObject({ consent: true })
  await select('new.pdf')
  expect(request.signal?.aborted).toBe(true)
  await act(async () => finish(Response.json({
    version: 1, documentId: JSON.parse(String(request.body)).source.documentId, proposedRules: [], unresolvedInstructions: [],
  })))
  expect(host.textContent).toContain('new.pdf')
  expect(host.textContent).not.toContain('The response contains no suggestions')
  expect(readRequirements().state.rules).toHaveLength(0)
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
