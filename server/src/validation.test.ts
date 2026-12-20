import { describe, expect, it } from 'vitest'
import { hasSensitiveKeys, isNonEmptyString, parseId, slugify } from './validation'

describe('server validation helpers', () => {
  it('detects sensitive keys recursively', () => {
    expect(hasSensitiveKeys({ runId: 1, status: 'Funded' })).toBe(false)
    expect(hasSensitiveKeys({ amount: 100 })).toBe(true)
    expect(hasSensitiveKeys({ nested: { salary: 1000 } })).toBe(true)
    expect(hasSensitiveKeys({ list: [{ plaintext: 'x' }] })).toBe(true)
  })

  it('parses positive ids including array params', () => {
    expect(parseId('42')).toBe(42)
    expect(parseId(['7', '8'])).toBe(7)
    expect(parseId('0')).toBeNull()
    expect(parseId('abc')).toBeNull()
    expect(parseId(undefined)).toBeNull()
  })

  it('validates non-empty strings and slugs', () => {
    expect(isNonEmptyString('Northstar Labs', 2, 80)).toBe(true)
    expect(isNonEmptyString(' ', 2, 80)).toBe(false)
    expect(slugify('Northstar Labs!')).toBe('northstar-labs')
    expect(slugify('***')).toBe('workspace')
  })
})
