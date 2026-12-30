import { describe, expect, it } from 'vitest'
import { buildRunCsv, csvCell, csvFileName } from './csv'

const ALICE = '0x1111111111111111111111111111111111111111'

describe('csvCell', () => {
  it('leaves plain text alone', () => {
    expect(csvCell('Funded')).toBe('Funded')
    expect(csvCell(42)).toBe('42')
    expect(csvCell(true)).toBe('true')
    expect(csvCell(null)).toBe('')
  })

  it('quotes cells with commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"')
  })

  it('prefixes formula starters so a spreadsheet cannot run them', () => {
    expect(csvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('-2')).toBe("'-2")
    expect(csvCell('@cmd')).toBe("'@cmd")
    expect(csvCell('\tTAB')).toBe("'\tTAB")
  })

  it('quotes a formula starter that also needs quoting', () => {
    expect(csvCell('=HYPERLINK("x","y")')).toBe('"\'=HYPERLINK(""x"",""y"")"')
  })
})

describe('buildRunCsv', () => {
  it('writes the public columns only', () => {
    const csv = buildRunCsv({ runId: 3, status: 'Funded', recipients: [{ address: ALICE, claimed: false, handle: '0xabc' }] })
    expect(csv).toBe(`run_id,status,recipient_address,claimed,payment_handle\r\n3,Funded,${ALICE},false,0xabc\r\n`)
    expect(csv).not.toMatch(/amount/i)
  })

  it('writes only the header for a run with no recipients', () => {
    expect(buildRunCsv({ runId: 0, status: 'Draft', recipients: [] })).toBe('run_id,status,recipient_address,claimed,payment_handle\r\n')
  })

  it('adds an amount column when decrypted amounts are supplied', () => {
    const csv = buildRunCsv({
      runId: 1,
      status: 'Funded',
      recipients: [{ address: ALICE, claimed: true, handle: '0xabc' }],
      amounts: new Map([[ALICE, '2,400.00']]),
    })
    expect(csv.split('\r\n')[0]).toBe('run_id,status,recipient_address,claimed,payment_handle,amount_cUSDCMock')
    expect(csv.split('\r\n')[1]).toBe(`1,Funded,${ALICE},true,0xabc,"2,400.00"`)
  })

  it('protects every cell, including a hostile status', () => {
    const csv = buildRunCsv({ runId: 1, status: '=cmd', recipients: [] , amounts: undefined })
    expect(csv).toBe('run_id,status,recipient_address,claimed,payment_handle\r\n')
    const hostile = buildRunCsv({ runId: 1, status: '=cmd', recipients: [{ address: ALICE, claimed: false, handle: '@x' }] })
    expect(hostile).toContain("'=cmd")
    expect(hostile).toContain("'@x")
  })
})

describe('csvFileName', () => {
  it('uses the run id and the UTC date', () => {
    expect(csvFileName(7, new Date('2026-12-30T23:59:00Z'))).toBe('payflow-run-7-2026-12-30.csv')
  })
})
