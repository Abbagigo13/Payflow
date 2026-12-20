const SENSITIVE_KEY_PARTS = ['amount', 'salary', 'compensation', 'wage', 'rate', 'plaintext']

export function hasSensitiveKeys(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasSensitiveKeys)
  if (!value || typeof value !== 'object') return false
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase()
    if (SENSITIVE_KEY_PARTS.some((part) => lower.includes(part))) return true
    if (hasSensitiveKeys(nested)) return true
  }
  return false
}

export function parseId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw) return null
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null
  return parsed
}

export function isNonEmptyString(value: unknown, min = 1, max = 500): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'workspace'
}
