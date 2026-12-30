import { ACCESS_FOOTNOTE, ACCESS_NOTE, ACCESS_ROWS } from './lib/accessModel'

/** The "who can decrypt what" table. Styled by the host page through the `variant` class. */
export function AccessTable({ variant }: { variant: 'docs' | 'landing' | 'plain' }) {
  return (
    <div className={`access-table access-table-${variant}`}>
      <div className="access-table-scroll">
        <table>
          <caption className="sr-only">Who can decrypt what</caption>
          <thead><tr><th scope="col">Data</th><th scope="col">Can decrypt</th></tr></thead>
          <tbody>
            {ACCESS_ROWS.map((row) => <tr key={row.data}><td>{row.data}</td><td>{row.who}</td></tr>)}
          </tbody>
        </table>
      </div>
      <p className="access-table-note">{ACCESS_NOTE}</p>
      <p className="access-table-note">{ACCESS_FOOTNOTE}</p>
    </div>
  )
}
