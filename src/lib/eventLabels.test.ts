import { describe, expect, it } from 'vitest'
import { privatePayrollAbi } from './privatePayroll'
import { EVENT_LABELS, eventLabel } from './eventLabels'

describe('event labels', () => {
  it('labels every event in the payroll ABI', () => {
    const names = privatePayrollAbi.filter((item) => item.type === 'event').map((item) => item.name)
    expect(names.length).toBeGreaterThanOrEqual(9)
    for (const name of names) expect(EVENT_LABELS[name], name).toBeDefined()
  })

  it('shows FundingSubmitted as its own label', () => {
    expect(eventLabel('FundingSubmitted').title).toBe('Funding submitted')
  })

  it('falls back for unknown events', () => {
    expect(eventLabel('Unknown').title).toBe('Payroll activity')
  })
})
