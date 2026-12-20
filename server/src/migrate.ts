import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'

const schemaPath = fileURLToPath(new URL('../db/schema.sql', import.meta.url))
const schema = readFileSync(schemaPath, 'utf8')

try {
  await pool.query(schema)
  console.log('Database schema applied.')
} finally {
  await pool.end()
}
