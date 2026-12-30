export type ActivityIcon = 'funded' | 'claimed' | 'approved'

export type EventLabel = { title: string; icon: ActivityIcon }

/** A human label for every event the payroll contract can emit. */
export const EVENT_LABELS: Record<string, EventLabel> = {
  PayrollRunCreated: { title: 'Payroll run created', icon: 'approved' },
  PaymentAdded: { title: 'Payment added', icon: 'approved' },
  PayrollRunApproved: { title: 'Payroll run approved', icon: 'approved' },
  FundingSubmitted: { title: 'Funding submitted', icon: 'funded' },
  PayrollRunFunded: { title: 'Payroll run funded', icon: 'funded' },
  PaymentClaimed: { title: 'Payment claimed', icon: 'claimed' },
  PayrollRunCompleted: { title: 'Payroll run completed', icon: 'claimed' },
  PayrollRunCancelled: { title: 'Payroll run cancelled', icon: 'approved' },
  PayrollRunExpired: { title: 'Unclaimed funds reclaimed', icon: 'funded' },
}

export function eventLabel(eventName: string): EventLabel {
  return EVENT_LABELS[eventName] ?? { title: 'Payroll activity', icon: 'approved' }
}
