import pg from 'pg'

const { Pool } = pg
pg.types.setTypeParser(20, (value) => Number.parseInt(value, 10))

if (!process.env.DATABASE_URL) {
  console.warn('DATABASE_URL is not set. Server database calls will fail until it is configured.')
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

export type QueryRow = pg.QueryResultRow

export async function query<T extends QueryRow = QueryRow>(text: string, params: unknown[] = []): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params)
}

export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
