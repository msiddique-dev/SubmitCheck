// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { confirmRequirements, sampleRequirements, storageKey, writeRequirements } from '../requirements/requirementState'
import type { ArchiveEntry, ArchiveInspection } from './archiveApi'
import { downloadReport } from '../validation/reportDocument'

vi.mock('../validation/reportDocument', async (importOriginal) => ({
  ...await importOriginal<typeof import('../validation/reportDocument')>(), downloadReport: vi.fn(),
}))

const entry = (filename: string, fields: Partial<ArchiveEntry> = {}): ArchiveEntry => ({
  path: filename, filename, extension: null, sizeBytes: 0, isDirectory: false,
  isEmpty: false, isNestedArchive: false, duplicateGroupId: null, ...fields,
})

const result: ArchiveInspection = {
  archiveName: 'demo.zip', archiveSizeBytes: 1500, fileCount: 4, folderCount: 1, expandedBytes: 22,
  extensions: [{ extension: '.txt', fileCount: 3 }, { extension: '.zip', fileCount: 1 }],
  entries: [
    entry('src', { isDirectory: true }),
    entry('empty.txt', { path: 'src/empty.txt', extension: '.txt', isEmpty: true }),
    entry('first.txt', { extension: '.txt', sizeBytes: 4, duplicateGroupId: 'duplicate-1' }),
    entry('second.txt', { extension: '.txt', sizeBytes: 4, duplicateGroupId: 'duplicate-1' }),
    entry('nested.zip', { extension: '.zip', sizeBytes: 14, isNestedArchive: true }),
  ],
  emptyFiles: ['src/empty.txt'],
  duplicateGroups: [{ id: 'duplicate-1', paths: ['first.txt', 'second.txt'] }],
  warnings: [{ code: 'nested_archive', message: 'Nested archive listed without opening its contents.', path: 'nested.zip' }],
}

let host: HTMLDivElement
let root: Root
let post: ReturnType<typeof vi.fn<(options: RequestInit) => Promise<Response>>>

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  post = vi.fn<(options: RequestInit) => Promise<Response>>().mockImplementation(async () => Response.json(result))
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (url === '/api/archives/inspect') return post(options)
    if (url === '/api/archives/limits') return Response.json({ maxArchiveBytes: 20 * 1024 * 1024 })
    return Response.json({ status: 'ok' })
  }))
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

async function render(hash: string, confirmed = false) {
  if (confirmed) writeRequirements(confirmRequirements(sampleRequirements())!)
  window.history.replaceState(null, '', hash)
  await act(async () => root.render(<App />))
}

async function navigate(hash: string) {
  await act(async () => {
    window.history.replaceState(null, '', hash)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

async function click(label: string) {
  const button = [...host.querySelectorAll('button')].find(item => item.textContent?.trim() === label)
  if (!button) throw new Error(`Button missing: ${label}`)
  await act(async () => button.click())
}

async function select(name: string) {
  const input = host.querySelector<HTMLInputElement>('input[type=file]')!
  const file = new File(['fixture'], name)
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
}

test('exposes submission navigation only after checklist confirmation', async () => {
  await render('#/requirements')
  expect(host.querySelector('a[href="#/submission"]')).toBeNull()
  await click('Load sample requirements')
  await click('Review and confirm')
  expect(host.querySelector('a[href="#/submission"]')).toBeNull()
  await click('Confirm requirements')
  expect(host.querySelector('a[href="#/submission"]')?.textContent).toContain('Continue to submission')
  await navigate('#/submission')
  expect(host.querySelector('[aria-current=step]')?.textContent).toContain('Submission')
  expect(host.textContent).toContain('One .zip file up to 20 MiB')
  expect(host.textContent).toContain('Back to requirements')
})

test('rejects direct submission navigation without confirmed requirements', async () => {
  await render('#/submission')
  expect(window.location.hash).toBe('#/requirements')
  expect(host.querySelector('.submission-panel')).toBeNull()
  expect(post).not.toHaveBeenCalled()
})

test('sends multipart ZIP selection, shows processing, and displays inspection findings and tree controls', async () => {
  let finish!: (response: Response) => void
  post.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve }))
  await render('#/submission', true)
  await select('demo.zip')
  expect(host.textContent).toContain('Uploading and inspecting ZIP')
  const request = post.mock.calls[0][0]
  expect(request.method).toBe('POST')
  expect((request.body as FormData).get('archive')).toMatchObject({ name: 'demo.zip' })

  await act(async () => finish(Response.json(result)))
  expect(host.textContent).toContain('demo.zip')
  expect(host.textContent).toContain('Duplicate content groups')
  expect(host.textContent).toContain('Nested archive')
  expect(host.querySelector('.archive-file')?.textContent).toContain('Duplicate')
  expect(host.querySelector('.archive-tree')?.textContent).not.toContain('empty.txt')
  await click('src')
  expect(host.querySelector('.archive-tree')?.textContent).toContain('empty.txt')
  expect(host.querySelector('.archive-tree .badge-advisory')?.textContent).toBe('Empty')
  await click('Collapse all')
  expect(host.querySelector('.archive-tree')?.textContent).not.toContain('empty.txt')
  await click('Expand all')
  expect(host.querySelector('.archive-tree')?.textContent).toContain('empty.txt')
})

test('shows rejected selections and server errors, then supports retry, replacement and removal', async () => {
  await render('#/submission', true)
  await select('notes.txt')
  expect(host.querySelector('[role=alert]')?.textContent).toContain('ending in .zip')
  expect(post).not.toHaveBeenCalled()

  post.mockResolvedValueOnce(Response.json({ code: 'invalid_zip', message: 'The ZIP is damaged.' }, { status: 400 }))
  await select('demo.zip')
  expect(host.querySelector('[role=alert]')?.textContent).toBe('The ZIP is damaged.')
  await click('Retry inspection')
  expect(host.textContent).toContain('demo.zip')

  const input = host.querySelector<HTMLInputElement>('input[type=file]')!
  const browse = vi.spyOn(input, 'click')
  await click('Replace archive')
  expect(browse).toHaveBeenCalledOnce()
  post.mockResolvedValueOnce(Response.json({ ...result, archiveName: 'replacement.zip' }))
  await select('replacement.zip')
  expect(host.textContent).toContain('replacement.zip')
  expect(host.textContent).not.toContain('demo.zip')
  await click('Remove archive')
  expect(host.textContent).toContain('Browse files')
  expect(host.textContent).not.toContain('replacement.zip')
})

test('starts a dropped ZIP inspection and aborts it on cancellation', async () => {
  let finish!: (response: Response) => void
  post.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve }))
  await render('#/submission', true)
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(drop, 'dataTransfer', { value: { files: [new File(['fixture'], 'drop.zip')] } })
  await act(async () => host.querySelector('.submission-drop')!.dispatchEvent(drop))
  expect(host.textContent).toContain('drop.zip')
  const signal = post.mock.calls[0][0].signal
  await click('Cancel inspection')
  expect(signal?.aborted).toBe(true)
  await act(async () => finish(Response.json(result)))
  expect(host.textContent).toContain('Browse files')
  expect(host.textContent).not.toContain('demo.zip')
})

test('back navigation retains metadata, while refresh and requirement edits return to the correct step', async () => {
  await render('#/submission', true)
  await select('demo.zip')
  await click('Back to requirements')
  expect(window.location.hash).toBe('#/requirements')
  await navigate('#/requirements')
  expect(host.textContent).toContain('Review requirements')
  await click('Edit requirements')
  const deleteRule = host.querySelector<HTMLButtonElement>('[aria-label^="Delete exact archive filename"]')!
  await act(async () => deleteRule.click())
  expect(host.querySelector('a[href="#/submission"]')).toBeNull()
  expect(JSON.parse(localStorage.getItem(storageKey)!).confirmed).toBe(false)
  await click('Review and confirm')
  await click('Confirm requirements')
  await navigate('#/submission')
  expect(host.textContent).toContain('demo.zip')
  expect(post).toHaveBeenCalledOnce()

  await act(async () => root.unmount())
  root = createRoot(host)
  await render('#/submission')
  expect(host.textContent).toContain('Browse files')
  expect(host.textContent).not.toContain('demo.zip')
  expect(localStorage.getItem(storageKey)).not.toContain('demo.zip')
})

test('runs validation on the current inspection and revalidates edited requirements without uploading again', async () => {
  await render('#/submission', true)
  expect(host.textContent).not.toContain('Run validation')
  await select('demo.zip')
  await click('Run validation')
  expect(window.location.hash).toBe('#/validation')
  await navigate('#/validation')
  expect(host.querySelector('.validation-summary')?.textContent).toContain('Required fixes found')
  expect(host.querySelectorAll('.validation-rule')).toHaveLength(9)
  await click('Advisory')
  expect(host.querySelectorAll('.validation-rule')).toHaveLength(2)

  await navigate('#/requirements')
  await click('Edit requirements')
  const deleteRule = host.querySelector<HTMLButtonElement>('[aria-label^="Delete exact archive filename"]')!
  await act(async () => deleteRule.click())
  await navigate('#/validation')
  expect(window.location.hash).toBe('#/requirements')
  expect(host.querySelector('.validation-summary')).toBeNull()

  await click('Review and confirm')
  await click('Confirm requirements')
  await navigate('#/submission')
  await click('Run validation')
  await navigate('#/validation')
  expect(host.querySelectorAll('.validation-rule')).toHaveLength(8)
  expect(host.querySelector('.validation-rules')?.textContent).not.toContain('Exact archive filename')
  expect(post).toHaveBeenCalledOnce()

  await act(async () => root.unmount())
  root = createRoot(host)
  await render('#/validation')
  expect(host.querySelector('.validation-summary')).toBeNull()
  expect(window.location.hash).toBe('#/submission')
  await navigate('#/submission')
  expect(host.textContent).not.toContain('Run validation')
  expect(JSON.parse(localStorage.getItem(storageKey)!).confirmed).toBe(true)
})

test('drops the old report during replacement, ignores canceled responses, and clears validation when removed', async () => {
  await render('#/submission', true)
  await select('demo.zip')
  await click('Run validation')
  await navigate('#/validation')
  expect(host.querySelector('.validation-heading')?.textContent).toContain('demo.zip')
  await navigate('#/submission')

  let finish!: (response: Response) => void
  post.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve }))
  await select('older.zip')
  expect(host.textContent).not.toContain('Run validation')
  await navigate('#/validation')
  expect(window.location.hash).toBe('#/submission')
  expect(host.querySelector('.validation-panel')).toBeNull()
  await navigate('#/submission')
  await click('Cancel inspection')
  post.mockResolvedValueOnce(Response.json({ ...result, archiveName: 'replacement.zip' }))
  await select('replacement.zip')
  await act(async () => finish(Response.json({ ...result, archiveName: 'older.zip' })))
  await click('Run validation')
  await navigate('#/validation')
  expect(host.querySelector('.validation-heading')?.textContent).toContain('replacement.zip')
  expect(host.querySelector('.validation-heading')?.textContent).not.toContain('older.zip')

  await navigate('#/submission')
  await click('Remove archive')
  await navigate('#/validation')
  expect(host.querySelector('.validation-panel')).toBeNull()
  expect(window.location.hash).toBe('#/submission')
})

test('opens Results and exports all checks through an active filter, then blocks the stale report', async () => {
  await render('#/submission', true)
  await navigate('#/results')
  expect(window.location.hash).toBe('#/submission')
  await navigate('#/submission')
  await select('demo.zip')
  await click('Run validation')
  await navigate('#/validation')
  expect(host.querySelector('a[href="#/results"]')?.textContent).toContain('View report')
  await navigate('#/results')
  expect(host.querySelector('[aria-current=step]')?.textContent).toContain('Results')
  expect(host.querySelector('time')?.dateTime).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  await click('Advisory')
  expect(host.querySelectorAll('.validation-rule')).toHaveLength(2)
  await click('Download HTML report')
  const html = vi.mocked(downloadReport).mock.lastCall?.[0] ?? ''
  const exported = new DOMParser().parseFromString(html, 'text/html')
  expect(exported.querySelectorAll('article')).toHaveLength(9)
  expect(exported.body.textContent).toContain('Nested archive listed without opening its contents.')
  await navigate('#/submission')
  await click('Remove archive')
  await navigate('#/results')
  expect(host.textContent).not.toContain('Download HTML report')
  expect(window.location.hash).toBe('#/submission')
})
