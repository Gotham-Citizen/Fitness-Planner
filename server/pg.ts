// Neon PostgreSQL access through a small query adapter.
//
// The API and repository code call `prepare().bind().first()/all()/run()`
// with `?` placeholders. This module runs those calls on top of `pg` and
// converts the placeholders, so the repository stays readable while every
// query runs on Neon PostgreSQL.
//
// Deployed in the Worker, queries use a `pg` Client created for each request
// from the Hyperdrive binding (env.HYPERDRIVE.connectionString). Hyperdrive
// pools the real database connections, and Workers do not allow a client or
// pool to live across requests.

import { AsyncLocalStorage } from 'node:async_hooks'
import pg from 'pg'
import type { QueryResult, QueryResultRow } from 'pg'

const { Client, Pool, types } = pg

// COUNT(*) is BIGINT; Postgres returns int8 as a string by default. The app
// adds and multiplies these counts, so parse them as numbers.
types.setTypeParser(20, (value: string) => Number(value))

export interface DbResult<T = Record<string, unknown>> {
  results: T[]
  success: boolean
  meta: { changes: number }
}

export interface DbStatement {
  bind(...values: unknown[]): DbStatement
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<DbResult<T>>
  run(): Promise<DbResult<Record<string, unknown>>>
}

export interface Database {
  prepare(sql: string): DbStatement
  batch(statements: DbStatement[]): Promise<DbResult[]>
  exec(sql: string): Promise<void>
}

/** The slice of the Hyperdrive binding this module reads. */
export interface HyperdriveBinding {
  connectionString: string
}

export interface DatabaseEnv {
  HYPERDRIVE?: HyperdriveBinding
}

// Turn `?` placeholders into `$1`, `$2`, … while skipping quoted SQL literals.
export const toPgPlaceholders = (sql: string): string => {
  let out = ''
  let index = 0
  let quote: string | null = null
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i]
    if (quote) {
      out += ch
      if (ch === quote) {
        if (sql[i + 1] === quote) {
          out += sql[i + 1]
          i += 1
        } else {
          quote = null
        }
      }
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      out += ch
      continue
    }
    if (ch === '?') {
      index += 1
      out += `$${index}`
      continue
    }
    out += ch
  }
  return out
}

interface Queryable {
  query(text: string, values?: unknown[]): Promise<QueryResult>
}

// Single-connection transaction client, as returned by Pool.connect().
interface PooledClient {
  query(text: string, values?: unknown[]): Promise<QueryResult>
  release(): void
}

// The database for the current Worker request (or scheduled job).
const scope = new AsyncLocalStorage<Database>()

class PgStatement implements DbStatement {
  private readonly owner: PgDatabase

  private readonly sql: string

  private readonly params: unknown[]

  constructor(owner: PgDatabase, sql: string, params: unknown[] = []) {
    this.owner = owner
    this.sql = sql
    this.params = params
  }

  bind(...values: unknown[]): DbStatement {
    return new PgStatement(this.owner, this.sql, values)
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    const result = await this.owner.query(this.sql, this.params)
    return (result.rows[0] as T | undefined) ?? null
  }

  async all<T = Record<string, unknown>>(): Promise<DbResult<T>> {
    return this.owner.runQuery(this.sql, this.params) as Promise<DbResult<T>>
  }

  async run(): Promise<DbResult<Record<string, unknown>>> {
    return this.owner.runQuery(this.sql, this.params)
  }

  // Batch member: runs on the transaction's client.
  runOn(client: Queryable): Promise<DbResult<Record<string, unknown>>> {
    return this.owner.runOn(client, this.sql, this.params)
  }
}

class PgDatabase implements Database {
  private readonly queryable: Queryable

  private readonly pool: pg.Pool | null

  constructor(exec: Queryable, pool: pg.Pool | null = null) {
    this.queryable = exec
    this.pool = pool
  }

  prepare(sql: string): DbStatement {
    return new PgStatement(this, sql)
  }

  query(sql: string, params: unknown[]): Promise<QueryResult> {
    return this.queryable.query(toPgPlaceholders(sql), params)
  }

  async runOn(client: Queryable, sql: string, params: unknown[]): Promise<DbResult<Record<string, unknown>>> {
    const result = await client.query(toPgPlaceholders(sql), params)
    return {
      results: result.rows as QueryResultRow[],
      success: true,
      meta: { changes: result.rowCount ?? 0 },
    }
  }

  async runQuery(sql: string, params: unknown[]): Promise<DbResult<Record<string, unknown>>> {
    return this.runOn(this.queryable, sql, params)
  }

  async batch(statements: DbStatement[]): Promise<DbResult[]> {
    if (statements.length === 0) return []
    const run = async (client: Queryable): Promise<DbResult[]> => {
      await client.query('BEGIN')
      try {
        const results: DbResult[] = []
        for (const statement of statements) {
          if (!(statement instanceof PgStatement)) {
            throw new Error('batch() accepts statements created by prepare()')
          }
          results.push(await statement.runOn(client))
        }
        await client.query('COMMIT')
        return results
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        throw err
      }
    }
    if (!this.pool) return run(this.queryable)
    const client = await this.pool.connect() as unknown as PooledClient
    try {
      return await run(client)
    } finally {
      client.release()
    }
  }

  async exec(sql: string): Promise<void> {
    await this.queryable.query(sql)
  }
}

const state: { pool: pg.Pool | null; nodeDb: PgDatabase | null } = { pool: null, nodeDb: null }

const getPool = (): pg.Pool => {
  if (state.pool) return state.pool
  const connectionString = process.env.DATABASE_URL || process.env.DATABASE_URL_UNPOOLED
  if (!connectionString) {
    throw new Error('Neon connection string is not set. Bind HYPERDRIVE or set DATABASE_URL / DATABASE_URL_UNPOOLED.')
  }
  const local = /localhost|127\.0\.0\.1|\[::1\]/.test(connectionString)
  const hasSslMode = /[?&]sslmode=/.test(connectionString)
  state.pool = new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
    ...(local || hasSslMode ? {} : { ssl: { rejectUnauthorized: false } }),
  })
  state.pool.on('error', (err) => {
    console.error('PostgreSQL pool error:', err)
  })
  return state.pool
}

export const closePool = async (): Promise<void> => {
  const pool = state.pool
  state.pool = null
  state.nodeDb = null
  if (pool) await pool.end()
}

/**
 * Run `fn` with a request-scoped database.
 *
 * In the Worker this opens one `pg` Client on the Hyperdrive connection string
 * and closes it when `fn` settles. Outside the Worker (local scripts/tests) it
 * falls back to a `pg` Pool on DATABASE_URL (the pooled Neon URL), or
 * DATABASE_URL_UNPOOLED when only the direct URL is set.
 */
export const runWithDatabase = async <T>(
  runtimeEnv: DatabaseEnv | undefined,
  fn: () => Promise<T> | T,
): Promise<T> => {
  if (scope.getStore()) return await fn()
  const hyperdrive = runtimeEnv?.HYPERDRIVE?.connectionString
  if (hyperdrive) {
    // Connect on the first query instead of on every request, so routes that
    // never touch the database (for example /api/health) stay fast.
    const client = new Client({ connectionString: hyperdrive })
    let connecting: Promise<unknown> | null = null
    const ensureConnected = (): Promise<unknown> => {
      if (!connecting) connecting = client.connect()
      return connecting
    }
    const lazy = {
      async query(text: string, values?: unknown[]): Promise<QueryResult> {
        await ensureConnected()
        return client.query(text, values as never)
      },
    }
    const db = new PgDatabase(lazy)
    try {
      return await scope.run(db, fn)
    } finally {
      if (connecting) await client.end().catch(() => {})
    }
  }
  const pool = getPool()
  if (!state.nodeDb) state.nodeDb = new PgDatabase(pool, pool)
  return await scope.run(state.nodeDb, fn)
}

export const getDatabase = (): Database => {
  const scoped = scope.getStore()
  if (scoped) return scoped
  const pool = getPool()
  if (!state.nodeDb) state.nodeDb = new PgDatabase(pool, pool)
  return state.nodeDb
}
