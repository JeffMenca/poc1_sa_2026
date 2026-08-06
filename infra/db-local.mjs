/**
 * Postgres without Docker and without installing anything system-wide.
 *
 *   npm i -D embedded-postgres     downloads the real PostgreSQL binaries
 *   node infra/db-local.mjs        keeps running; Ctrl+C to stop
 *
 * Leaves the database at postgres://poc:poc_password_dev@localhost:5433/poc_auth.
 * `npm run infra:up` is still the recommended path — it also brings up both API
 * instances and the balancer.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.POSTGRES_PORT ?? 5433);

let EmbeddedPostgres;
try {
  ({ default: EmbeddedPostgres } = await import('embedded-postgres'));
} catch {
  console.error('Missing dependency. Install it with:  npm i -D embedded-postgres');
  process.exit(1);
}

const pg = new EmbeddedPostgres({
  databaseDir: path.join(root, '.pgdata'),
  user: 'poc',
  password: 'poc_password_dev',
  port: PORT,
  persistent: true,
});

await pg.initialise().catch(() => {}); // already initialised by a previous run
await pg.start();
await pg.createDatabase('poc_auth').catch(() => {}); // already exists

// Same schema file Docker uses.
const { Client } = await import('pg');
const client = new Client({
  host: 'localhost',
  port: PORT,
  user: 'poc',
  password: 'poc_password_dev',
  database: 'poc_auth',
});
await client.connect();
try {
  await client.query(readFileSync(path.join(root, 'infra', 'db', 'init.sql'), 'utf8'));
  console.log('[db] schema created');
} catch {
  console.log('[db] schema already existed');
}
await client.end();

console.log(`[db] ready at postgres://poc:poc_password_dev@localhost:${PORT}/poc_auth`);
console.log('[db] next, in another terminal:  node infra/sin-docker.mjs');

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await pg.stop();
    process.exit(0);
  });
}
