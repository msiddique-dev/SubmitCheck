import { describeRule, emptyDraft, formatMb, parseRule, ruleSetIssue } from '../requirements/rules'
import type { Rule, RuleKind } from '../requirements/rules'

export interface DocumentPage { number: number; text: string }
export interface Instruction {
  id: string
  excerpt: string
  page: number
  explanation: string
  needsClarification: boolean
  rule?: Rule
}

type Candidate = [kind: RuleKind, value?: string, limit?: string]
type Pattern = [expression: RegExp, read: (match: RegExpMatchArray) => Candidate | null]

// Require a complete instruction line. Alternatives or qualifications left on the line
// deliberately make a pattern fail, and the source stays available for manual review.
const patterns: Pattern[] = [
  [/^(?:name (?:the|your) (?:zip|archive)|save (?:the|your) (?:zip|archive)) as ["'“‘]?([\w.-]+\.zip)["'”’]?\.?$/i, m => ['archiveName', m[1]]],
  [/^(?:zip|archive) filename:\s*["'“‘]?([\w.-]+\.zip)["'”’]?\.?$/i, m => ['archiveName', m[1]]],
  [/^(?:include|provide) (?:the file )?["'“‘]?([\w-][\w.-]*\.[a-z0-9][a-z0-9_+-]{0,15})["'”’]?\.?$/i, m => ['requiredFilename', m[1]]],
  [/^(?:include|provide) (?:a |an |at least one )?(\.[a-z0-9][a-z0-9_+-]{0,15}) file\.?$/i, m => ['requiredExtension', m[1]]],
  [/^(?:include|provide) at least (\d+) (\.[a-z0-9][a-z0-9_+-]{0,15}) files?\.?$/i, m => ['minCount', m[2], m[1]]],
  [/^(?:include|provide) (?:at most|no more than) (\d+) (\.[a-z0-9][a-z0-9_+-]{0,15}) files?\.?$/i, m => ['maxCount', m[2], m[1]]],
  [/^(?:maximum (?:zip|archive) size:\s*|(?:the )?(?:zip|archive) (?:size )?must (?:not exceed|be at most) )(\d+(?:\.\d{1,6})?)\s*(KiB|MiB|GiB|KB|MB|GB|bytes?)\.?$/i,
    m => {
      const unit = m[2].toLowerCase()
      const multipliers: Record<string, bigint> = { byte: 1n, bytes: 1n, kb: 1000n, mb: 1000000n, gb: 1000000000n, kib: 1024n, mib: 1048576n, gib: 1073741824n }
      const [integer, fraction = ''] = m[1].split('.')
      const scaled = BigInt(integer + fraction) * multipliers[unit]
      const divisor = 10n ** BigInt(fraction.length)
      if (scaled % divisor !== 0n || scaled / divisor > BigInt(Number.MAX_SAFE_INTEGER)) return null
      return ['maxArchiveSize', formatMb(Number(scaled / divisor))]
    }],
  [/^(?:do not include|never include|no) (\.[a-z0-9][a-z0-9_+-]{0,15}) files?\.?$/i, m => ['forbiddenExtension', m[1]]],
  [/^(?:include|provide) (?:the |a )?folder ["'“‘]?([\w-]+(?:\/[\w.-]+)*)["'”’]?\.?$/i, m => ['requiredFolder', m[1]]],
  [/^(?:do not include|no) (?:empty|zero-byte) files\.?$/i, () => ['emptyFiles']],
  [/^(?:do not include|no) duplicate files\.?$/i, () => ['duplicateFiles']],
]

function matchLine(line: string, id: string): Rule | undefined {
  if (line.length > 500 || /\b(?:or|either|unless|except)\b|[<>{}\[\]*?]|(?:roll[\s_-]*(?:no|number)|student[\s_-]*id|your[\s_-]*name|your[\s_-]*id|xxxxx)/i.test(line)) return
  for (const [expression, read] of patterns) {
    const match = line.match(expression)
    if (!match) continue
    const candidate = read(match)
    if (!candidate) return
    const [kind, value = '', limit = ''] = candidate
    return parseRule({ ...emptyDraft, kind, value, limit }, id).rule
  }
}

export function suggestRequirements(pages: readonly DocumentPage[]) {
  const instructions: Instruction[] = []
  const seen = new Set<string>()
  let truncated = false
  for (const { number, text } of pages) {
    const lines = text.split(/\r?\n/).filter(line => line.trim())
    for (const [index, excerpt] of lines.entries()) {
      const line = cleanLine(excerpt)
      if (instructions.length >= 200) { truncated = true; break }
      const id = `${number}-${index}`
      const rule = matchLine(line, id)
      if (rule) {
        const key = `${rule.kind}:${describeRule(rule).toLowerCase()}`
        if (seen.has(key)) continue
        seen.add(key)
      }
      const continuation = /^(?:or|alternatively|unless|except|if)\b/i.test(cleanLine(lines[index + 1] ?? '')) ||
        /\b(?:either|options|alternatives)\s*[:.]?$/i.test(cleanLine(lines[index - 1] ?? ''))
      instructions.push({ id, excerpt, page: number, rule, needsClarification: !rule || continuation,
        explanation: continuation ? 'A nearby line may qualify this instruction. Review the surrounding text.' :
          rule ? `The line explicitly describes ${rule.label.toLowerCase()}.` : 'Review this line in context and enter any applicable requirement manually.' })
    }
    if (truncated) break
  }

  const proposed = instructions.flatMap(({ rule }) => rule ? [rule] : [])
  for (const item of instructions) {
    if (!item.rule) continue
    const conflict = proposed.some(other => other !== item.rule && ruleSetIssue([item.rule!, other]))
    if (conflict) {
      item.needsClarification = true
      item.explanation = 'This suggestion conflicts with another instruction. Check the PDF and edit or enter the intended rule manually.'
    }
  }
  // Some count contradictions require three or more rules, such as several named files and a shared cap.
  const groups = new Map<string, Instruction[]>()
  for (const item of instructions) {
    const rule = item.rule
    if (!rule) continue
    const extension = 'extension' in rule.config ? rule.config.extension
      : rule.kind === 'requiredFilename' ? /\.[^.]+$/.exec(rule.config.filename)?.[0].toLowerCase() : undefined
    if (!extension) continue
    const group = groups.get(extension) ?? []
    group.push(item)
    groups.set(extension, group)
  }
  for (const group of groups.values()) {
    if (!ruleSetIssue(group.map(item => item.rule!))) continue
    for (const item of group) {
      item.needsClarification = true
      item.explanation = 'Review these file requirements together. Their names, extensions or allowed counts conflict.'
    }
  }
  return { instructions, truncated }
}

function cleanLine(line: string) {
  return line.trim().replace(/^(?:[-•–]|\d+[.)])\s+/, '')
}
