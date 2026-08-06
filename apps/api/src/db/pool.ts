/**
 * Postgres access through plain `pg`, so the SQL each strategy needs stays
 * visible.
 *
 * Queries are counted per request: that number is what the UI reports as
 * "database reads to authenticate", the measurable difference between
 * validating a session and verifying a signature.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import { config } from '../config.ts';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
});

const queryCounter = new AsyncLocalStorage<{ count: number }>();

export function withQueryCounter<T>(fn: () => T): T {
  return queryCounter.run({ count: 0 }, fn);
}

export function getQueryCount(): number {
  return queryCounter.getStore()?.count ?? 0;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const store = queryCounter.getStore();
  if (store) store.count += 1;
  const result = await pool.query<T>(text, params);
  return result.rows;
}

export async function queryOne<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function transaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function waitForDatabase(retries = 30): Promise<void> {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (error) {
      if (attempt === retries) throw error;
      if (attempt === 1) console.log(`[${config.instanceId}] waiting for Postgres...`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}
