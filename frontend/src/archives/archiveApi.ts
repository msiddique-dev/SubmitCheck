export interface ArchiveEntry {
  path: string
  filename: string
  extension: string | null
  sizeBytes: number
  isDirectory: boolean
  isEmpty: boolean
  isNestedArchive: boolean
  duplicateGroupId: string | null
}

export interface ArchiveInspection {
  archiveName: string
  archiveSizeBytes: number
  fileCount: number
  folderCount: number
  expandedBytes: number
  extensions: { extension: string | null; fileCount: number }[]
  entries: ArchiveEntry[]
  emptyFiles: string[]
  duplicateGroups: { id: string; paths: string[] }[]
  warnings: { code: string; message: string; path: string | null }[]
}

export async function getArchiveLimit(signal: AbortSignal): Promise<number> {
  const response = await fetch('/api/archives/limits', { signal })
  if (!response.ok) throw new Error('The inspection service is unavailable.')
  const { maxArchiveBytes } = await response.json()
  if (!Number.isSafeInteger(maxArchiveBytes) || maxArchiveBytes <= 0) throw new Error('The upload limit could not be loaded.')
  return maxArchiveBytes
}

export async function inspectArchive(file: File, signal: AbortSignal): Promise<ArchiveInspection> {
  const form = new FormData()
  form.append('archive', file)
  const response = await fetch('/api/archives/inspect', { method: 'POST', body: form, signal })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    if (typeof payload?.code === 'string' && typeof payload.message === 'string') throw new Error(payload.message)
    if (response.status === 413) throw new Error('The ZIP exceeds the server upload limit.')
    throw new Error('The inspection service could not process this upload. Try again.')
  }
  if (typeof payload?.archiveName !== 'string' || !Array.isArray(payload.entries) || !Array.isArray(payload.warnings)) {
    throw new Error('The inspection service returned an unexpected response. Try again.')
  }
  return payload
}

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })

export function formatBytes(bytes: number) {
  const unit = bytes >= 1024 ** 2 ? 'MiB' : bytes >= 1024 ? 'KiB' : 'B'
  const value = unit === 'MiB' ? bytes / 1024 ** 2 : unit === 'KiB' ? bytes / 1024 : bytes
  return `${numberFormat.format(value)} ${unit}`
}
