import type { DocumentPage } from './suggestions'

export interface ExtractedDocument {
  filename: string
  sizeBytes: number
  pageCount: number
  status: 'extracted' | 'partial' | 'no_text'
  pages: DocumentPage[]
  warnings: { code: string; message: string; page: number | null }[]
}

export async function getPdfLimit(signal: AbortSignal): Promise<number> {
  const response = await fetch('/api/documents/limits', { signal })
  if (!response.ok) throw new Error('PDF upload is unavailable.')
  const { maxPdfBytes } = await response.json()
  if (!Number.isSafeInteger(maxPdfBytes) || maxPdfBytes <= 0) throw new Error('The PDF upload limit is unavailable.')
  return maxPdfBytes
}

export async function extractPdf(file: File, signal: AbortSignal): Promise<ExtractedDocument> {
  const form = new FormData()
  form.append('document', file)
  const response = await fetch('/api/documents/extract', { method: 'POST', body: form, signal })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof payload?.code === 'string' && typeof payload.message === 'string' ? payload.message
      : response.status === 413 ? 'The PDF exceeds the upload limit.' : 'The PDF could not be read. Try again.'
    throw new Error(message)
  }
  if (typeof payload?.filename !== 'string' || !Array.isArray(payload.pages) || !Array.isArray(payload.warnings)) {
    throw new Error('The PDF service returned an unexpected response.')
  }
  return payload
}
