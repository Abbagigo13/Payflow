/**
 * CSV export helpers. Pure and DOM-free so they can be unit tested.
 * Cells that a spreadsheet could read as a formula are prefixed with an apostrophe.
 */

const FORMULA_START = /^[=+\-@\t\r]/

/** Escapes one CSV cell and neutralizes spreadsheet formula injection. */
export function csvCell(value: string | number | boolean | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (FORMULA_START.test(text)) text = `'${text}`
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`
  return text
}

function csvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map(csvCell).join(',')
}

export type CsvRecipient = { address: string; claimed: boolean; handle: string }

export type RunCsvInput = {
  runId: number
  status: string
  recipients: CsvRecipient[]
  /** Optional decrypted amounts keyed by lowercase recipient address. Adds an `amount` column. */
  amounts?: Map<string, string>
}

/** Public data only: no amounts unless the caller explicitly passes decrypted ones. */
export function buildRunCsv(input: RunCsvInput): string {
  const header = ['run_id', 'status', 'recipient_address', 'claimed', 'payment_handle']
  if (input.amounts) header.push('amount_cUSDCMock')
  const rows = input.recipients.map((recipient) => {
    const cells: Array<string | number | boolean> = [input.runId, input.status, recipient.address, recipient.claimed, recipient.handle]
    if (input.amounts) cells.push(input.amounts.get(recipient.address.toLowerCase()) ?? '')
    return csvRow(cells)
  })
  return [csvRow(header), ...rows].join('\r\n') + '\r\n'
}

/** `payflow-run-<id>-<date>.csv`, with the UTC date as YYYY-MM-DD. */
export function csvFileName(runId: number, date: Date = new Date()): string {
  return `payflow-run-${runId}-${date.toISOString().slice(0, 10)}.csv`
}

/** Starts a browser download. Nothing is uploaded anywhere. */
export function downloadCsv(fileName: string, text: string): void {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
