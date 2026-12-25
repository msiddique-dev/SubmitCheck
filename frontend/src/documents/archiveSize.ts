const multipliers: Record<string, bigint> = {
  byte: 1n, bytes: 1n, kb: 1000n, mb: 1_000_000n, gb: 1_000_000_000n,
  kib: 1024n, mib: 1_048_576n, gib: 1_073_741_824n,
}

export function archiveSizeInBytes(amount: string, unit: string): number | undefined {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/u.exec(amount)
  const multiplier = multipliers[unit.toLowerCase()]
  if (!match || typeof multiplier !== 'bigint') return
  const [, integer, fraction = ''] = match
  const scaled = BigInt(integer + fraction) * multiplier
  const divisor = 10n ** BigInt(fraction.length)
  const bytes = scaled / divisor
  if (scaled % divisor === 0n && bytes > 0n && bytes <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(bytes)
}
