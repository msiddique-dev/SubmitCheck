import { Archive, Copy, File, FileText, Folder, Hash, HardDrive, Pencil, ShieldBan, Trash2 } from 'lucide-react'
import { describeRule } from './rules'
import type { Rule, RuleKind } from './rules'

const icons = {
  archiveName: Archive, requiredFilename: FileText, requiredExtension: File,
  minCount: Hash, maxCount: Hash, maxArchiveSize: HardDrive,
  forbiddenExtension: ShieldBan, requiredFolder: Folder, emptyFiles: File, duplicateFiles: Copy,
} satisfies Record<RuleKind, typeof File>

const pdfMethods = { ai: 'AI-assisted', pattern: 'PDF pattern', manual: 'Manual from PDF' }
const sourceLabels = { pdf: 'PDF source', manual: 'Manual', sample: 'Sample rule' }

type RuleListProps = { rules: readonly Rule[] } & (
  { onEdit: (rule: Rule) => void; onDelete: (rule: Rule) => void } |
  { onEdit?: never; onDelete?: never }
)

export function RuleList({ rules, onEdit, onDelete }: RuleListProps) {
  const showSampleBadges = rules.some((rule) => rule.source !== 'sample')

  return (
    <ul className="rule-list" aria-label="Requirements">
      {rules.map((rule) => {
        const Icon = icons[rule.kind]
        const description = describeRule(rule)
        return (
          <li className="rule-row" key={rule.id}>
            <span className="rule-icon"><Icon size={18} aria-hidden="true" /></span>
            <div className="rule-copy">
              <h3>{rule.label}</h3>
              <p>{description}</p>
              {rule.pdfSource && <p className="rule-source">{rule.pdfSource.filename} · Page {rule.pdfSource.page}</p>}
              <p className="rule-source">{rule.pdfSource?.method ? pdfMethods[rule.pdfSource.method] : sourceLabels[rule.source]}</p>
            </div>
            <div className="rule-tags">
              <span className={rule.severity === 'error' ? 'badge badge-required' : 'badge badge-advisory'}>{rule.severity === 'error' ? 'Required' : 'Advisory'}</span>
              {showSampleBadges && rule.source === 'sample' && <span className="badge sample-badge">Sample</span>}
            </div>
            {onEdit && onDelete && (
              <div className="rule-actions">
                <button className="icon-button" type="button" aria-label={`Edit ${rule.label.toLowerCase()} ${description}`} title="Edit requirement" onClick={() => onEdit(rule)}><Pencil size={18} aria-hidden="true" /></button>
                <button className="icon-button icon-danger" type="button" aria-label={`Delete ${rule.label.toLowerCase()} ${description}`} title="Delete requirement" onClick={() => onDelete(rule)}><Trash2 size={18} aria-hidden="true" /></button>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function RequirementSummary({ rules }: { rules: readonly Rule[] }) {
  const required = rules.filter((rule) => rule.severity === 'error').length
  const total = rules.length

  return (
    <p className="requirement-summary">
      <strong>{total} {total === 1 ? 'requirement' : 'requirements'}</strong>
      {total > 0 && <> · {required} required · {total - required} advisory</>}
    </p>
  )
}
