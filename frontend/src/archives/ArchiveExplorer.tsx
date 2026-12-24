import { Archive, ChevronRight, File, FileArchive, Folder, FolderOpen, Search } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { formatBytes } from './archiveApi'
import type { ArchiveEntry, ArchiveInspection } from './archiveApi'

interface BranchProps {
  items: ArchiveEntry[]
  childrenByPath: Map<string, ArchiveEntry[]>
  expanded: ReadonlySet<string>
  toggle: (path: string) => void
  depth: number
}

function FolderBranch({ entry, branch }: { entry: ArchiveEntry; branch: BranchProps }) {
  const id = useId()
  const open = branch.expanded.has(entry.path)
  const children = branch.childrenByPath.get(entry.path) ?? []
  const Icon = open ? FolderOpen : Folder

  return (
    <li>
      <button className="archive-tree-row archive-folder" type="button" aria-expanded={open} aria-controls={id}
        onClick={() => branch.toggle(entry.path)}>
        <ChevronRight className="archive-chevron" size={15} aria-hidden="true" />
        <Icon size={17} aria-hidden="true" /> <span>{entry.filename}</span>
      </button>
      <div id={id} hidden={!open}>
        {open && (children.length > 0
          ? <ArchiveBranch {...branch} items={children} depth={branch.depth + 1} />
          : <p className="archive-empty-folder">Empty folder</p>)}
      </div>
    </li>
  )
}

function ArchiveBranch(branch: BranchProps) {
  return (
    <ul className={`archive-branch${branch.depth > 0 && branch.depth <= 5 ? ' archive-branch-nested' : ''}`}>
      {branch.items.map((entry) => entry.isDirectory
        ? <FolderBranch key={entry.path} entry={entry} branch={branch} />
        : <li key={entry.path} className="archive-tree-row archive-file">
            {entry.isNestedArchive ? <FileArchive size={17} aria-hidden="true" /> : <File size={17} aria-hidden="true" />}
            <span className="archive-entry-name">{entry.filename}</span>
            <span className="archive-entry-size" title={`${entry.sizeBytes} bytes`}>{formatBytes(entry.sizeBytes)}</span>
            {(entry.isEmpty || entry.duplicateGroupId || entry.isNestedArchive) && (
              <span className="archive-entry-tags">
                {entry.isEmpty && <span className="badge badge-advisory">Empty</span>}
                {entry.duplicateGroupId && <span className="badge badge-required" title={entry.duplicateGroupId}>Duplicate</span>}
                {entry.isNestedArchive && <span className="badge">Nested archive</span>}
              </span>
            )}
          </li>)}
    </ul>
  )
}

function Findings({ archive }: { archive: ArchiveInspection }) {
  const { emptyFiles, duplicateGroups, warnings } = archive
  return (
    <section className="archive-findings" aria-labelledby="findings-title">
      <h3 id="findings-title"><Search size={17} aria-hidden="true" /> Inspection findings</h3>
      <p>Archive observations are shown here. Your checklist is evaluated in Validation.</p>
      {!emptyFiles.length && !duplicateGroups.length && !warnings.length && <p>No empty files, duplicate contents, or nested archives were found.</p>}
      {emptyFiles.length > 0 && <details>
        <summary>Empty files <span className="badge badge-advisory">{emptyFiles.length}</span></summary>
        <ul>{emptyFiles.map(path => <li key={path}>{path}</li>)}</ul>
      </details>}
      {duplicateGroups.length > 0 && <details>
        <summary>Duplicate content groups <span className="badge badge-required">{duplicateGroups.length}</span></summary>
        <ol>{duplicateGroups.map((group, index) => <li key={group.id}>
          <strong>Group {index + 1}</strong><ul>{group.paths.map(path => <li key={path}>{path}</li>)}</ul>
        </li>)}</ol>
      </details>}
      {warnings.length > 0 && <details>
        <summary>Archive notes <span className="badge">{warnings.length}</span></summary>
        <ul>{warnings.map(warning => <li key={`${warning.code}-${warning.path ?? ''}`}>
          {warning.path && <strong>{warning.path} · </strong>}{warning.message}
        </li>)}</ul>
      </details>}
    </section>
  )
}

export function ArchiveExplorer({ archive }: { archive: ArchiveInspection }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const { childrenByPath, folders } = useMemo(() => {
    const childrenByPath = new Map<string, ArchiveEntry[]>()
    const folders: string[] = []
    for (const entry of archive.entries) {
      if (entry.isDirectory) folders.push(entry.path)
      const slash = entry.path.lastIndexOf('/')
      const parent = slash === -1 ? '' : entry.path.slice(0, slash)
      const children = childrenByPath.get(parent) ?? []
      children.push(entry)
      childrenByPath.set(parent, children)
    }
    for (const children of childrenByPath.values()) children.sort((left, right) =>
      Number(right.isDirectory) - Number(left.isDirectory) || left.filename.localeCompare(right.filename))
    return { childrenByPath, folders }
  }, [archive.entries])

  function toggle(path: string) {
    setExpanded(previous => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  return (
    <div className="archive-results">
      <div className="archive-overview">
        <span className="icon-tile"><Archive size={22} aria-hidden="true" /></span>
        <div>
          <h3>{archive.archiveName}</h3>
          <p>{formatBytes(archive.archiveSizeBytes)} ZIP · {archive.fileCount} {archive.fileCount === 1 ? 'file' : 'files'} · {archive.folderCount} {archive.folderCount === 1 ? 'folder' : 'folders'}</p>
          <p>{formatBytes(archive.expandedBytes)} uncompressed</p>
        </div>
      </div>

      <section className="archive-tree" aria-labelledby="archive-contents-title">
        <div className="archive-tree-heading">
          <h3 id="archive-contents-title">Archive contents</h3>
          {folders.length > 0 && <div className="archive-tree-actions">
            <button className="text-button" type="button" onClick={() => setExpanded(new Set(folders))}>Expand all</button>
            <button className="text-button" type="button" onClick={() => setExpanded(new Set())}>Collapse all</button>
          </div>}
        </div>
        {archive.entries.length > 0
          ? <ArchiveBranch items={childrenByPath.get('') ?? []} childrenByPath={childrenByPath} expanded={expanded} toggle={toggle} depth={0} />
          : <p className="archive-empty-folder">This archive has no entries.</p>}
      </section>
      {archive.extensions.length > 0 && <section className="archive-extensions" aria-labelledby="extension-title">
        <h3 id="extension-title">File extensions</h3>
        <ul>{archive.extensions.map(item => <li className="badge" key={item.extension ?? ''}>{item.extension ?? 'No extension'} · {item.fileCount}</li>)}</ul>
      </section>}
      <Findings archive={archive} />
    </div>
  )
}
