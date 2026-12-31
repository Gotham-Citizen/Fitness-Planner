// Run one or more SQL files against the Neon PostgreSQL database named by
// DATABASE_URL_UNPOOLED (direct connection for migrations), falling back to
// DATABASE_URL. Each file executes inside one transaction.
//
//   node scripts/db-run.mjs server/sql/schema.sql
//   node scripts/db-run.mjs server/sql/generated/seed.sql

import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import pg from 'pg'

const { Client } = pg

try {
  process.loadEnvFile(resolve(process.cwd(), '.env'))
} catch {
  // No .env file: rely on the real environment.
}

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: node scripts/db-run.mjs <file.sql> [more.sql ...]')
  process.exit(1)
}

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!connectionString) {
  console.error('DATABASE_URL_UNPOOLED or DATABASE_URL is not set. Put your Neon connection string in .env or the environment.')
  process.exit(1)
}

const local = /localhost|127\.0\.0\.1|\[::1\]/.test(connectionString)
const hasSslMode = /[?&]sslmode=/.test(connectionString)
const client = new Client({
  connectionString,
  ...(local || hasSslMode ? {} : { ssl: { rejectUnauthorized: false } }),
})

await client.connect()
try {
  await client.query('BEGIN')
  for (const file of files) {
    const sql = await readFile(file, 'utf8')
    await client.query(sql)
    console.log(`Applied ${file}`)
  }
  await client.query('COMMIT')
} catch (err) {
  await client.query('ROLLBACK').catch(() => {})
  console.error('SQL run failed:', err instanceof Error ? err.message : err)
  process.exitCode = 1
} finally {
  await client.end()
}
