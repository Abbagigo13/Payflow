/** Who can decrypt what. Single source for the docs page, landing page and verify page. */
export type AccessRow = { data: string; who: string }

export const ACCESS_ROWS: AccessRow[] = [
  { data: 'A recipient\u2019s payment amount', who: 'The payroll contract, that recipient, and the administrator' },
  { data: 'Run total, funded flag and unclaimed amount', who: 'The payroll contract and the administrator' },
  { data: 'Token balances', who: 'The holder (and the token contract)' },
  { data: 'Public on-chain data: recipient addresses, run status and counts, claimed true/false, timestamps, event logs, and the encrypted handles themselves (a handle is a reference and reveals nothing)', who: 'Everyone' },
]

export const ACCESS_NOTE = 'Transfers between addresses are visible on-chain; only the amounts are hidden.'

/** Seen on the live contract: with a single payment, the run total is the same encrypted value as that payment. */
export const ACCESS_FOOTNOTE = 'In a run with a single recipient the run total is the same encrypted value as that recipient\u2019s payment, so that recipient can decrypt it as well.'

/** Trust assumptions and limits, stated openly. */
export const LIMITATIONS: string[] = [
  'A single administrator wallet controls a run.',
  'The contract cannot check that funding succeeded, because the result is encrypted. The administrator must decrypt the funded flag before opening claims. The app enforces this, but the contract trusts the administrator.',
  'The token approval for the payroll contract lasts 1 hour and is revoked after funding.',
  'The claim window is a 90-day constant.',
  'Workspace roles and treasury approvals live in an off-chain database and are not enforced on-chain.',
  'There has been no independent audit. This is a BNB testnet prototype.',
]
