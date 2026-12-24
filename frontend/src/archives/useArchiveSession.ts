import { useEffect, useRef, useState } from 'react'
import { formatBytes, getArchiveLimit, inspectArchive } from './archiveApi'
import type { ArchiveInspection } from './archiveApi'

type Upload = { status: 'idle' }
  | { status: 'processing'; name: string }
  | { status: 'failed'; message: string; file?: File }
  | { status: 'inspected'; archive: ArchiveInspection }

type Limit = { status: 'loading' } | { status: 'unavailable' } | { status: 'ready'; bytes: number }

export function useArchiveSession(active: boolean, onArchiveChange: () => void) {
  const [limit, setLimit] = useState<Limit>({ status: 'loading' })
  const [limitAttempt, setLimitAttempt] = useState(0)
  const [upload, setUpload] = useState<Upload>({ status: 'idle' })
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    void getArchiveLimit(controller.signal).then(
      (bytes) => { if (!controller.signal.aborted) setLimit({ status: 'ready', bytes }) },
      () => { if (!controller.signal.aborted) setLimit({ status: 'unavailable' }) },
    )
    return () => controller.abort()
  }, [active, limitAttempt])

  useEffect(() => () => request.current?.abort(), [])

  function remove() {
    onArchiveChange()
    request.current?.abort()
    request.current = null
    setUpload({ status: 'idle' })
  }

  async function select(files: File[]) {
    if (!files.length || limit.status !== 'ready') return
    onArchiveChange()
    request.current?.abort()
    request.current = null

    const [file] = files
    const zipName = file.name.length > 4 && file.name.toLowerCase().endsWith('.zip')
    if (files.length !== 1 || !zipName || file.size === 0 || file.size > limit.bytes) {
      const message = files.length !== 1 ? 'Choose one ZIP at a time.'
        : !zipName ? 'Choose a file ending in .zip.'
          : file.size === 0 ? 'This file is empty. Select a ZIP with archive data.'
            : `This ZIP exceeds the ${formatBytes(limit.bytes)} upload limit.`
      setUpload({ status: 'failed', message })
      return
    }

    const controller = new AbortController()
    request.current = controller
    setUpload({ status: 'processing', name: file.name })
    try {
      const archive = await inspectArchive(file, controller.signal)
      if (!controller.signal.aborted) setUpload({ status: 'inspected', archive })
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof TypeError ? 'Could not reach the inspection service. Check the connection and retry.'
          : error instanceof Error ? error.message : 'The ZIP could not be inspected. Try again.'
        setUpload({ status: 'failed', message, file })
      }
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return {
    limit, upload, select, remove,
    retryLimit: () => {
      setLimit({ status: 'loading' })
      setLimitAttempt((previous) => previous + 1)
    },
  }
}
