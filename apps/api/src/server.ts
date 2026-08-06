/**
 * Instance bootstrap.
 *
 * api-1 and api-2 run this same file; only INSTANCE_ID differs. Any state one
 * process keeps in memory and the other cannot see breaks the system — that is
 * the whole horizontal-scaling argument.
 */
import { config } from './config.ts';
import { createApp } from './app.ts';
import { pool, query, waitForDatabase } from './db/pool.ts';
import { seedDemoUsers } from './db/seed.ts';
import { purgeExpiredJwtState } from './auth/jwt.strategy.ts';

async function main(): Promise<void> {
  await waitForDatabase();
  await seedDemoUsers();

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[${config.instanceId}] API listening on :${config.port}`);
    console.log(
      `[${config.instanceId}] TTL -> access ${config.ttl.accessToken}s | refresh ${config.ttl.refreshToken}s | ` +
        `session idle ${config.ttl.sessionIdle}s / absolute ${config.ttl.sessionAbsolute}s`,
    );
  });

  // Both modes need this collector: expired sessions on one side, spent
  // denylist and refresh rows on the other. It is part of the cost of state.
  const cleanup = setInterval(() => {
    void Promise.all([
      purgeExpiredJwtState(),
      query(`DELETE FROM sessions WHERE absolute_expires_at < now() - interval '1 day'`),
      query(`DELETE FROM password_resets WHERE expires_at < now() - interval '1 day'`),
    ]).catch((error) => console.error('[cleanup]', error));
  }, 60_000);
  cleanup.unref();

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      console.log(`[${config.instanceId}] shutting down (${signal})`);
      clearInterval(cleanup);
      server.close(() => {
        void pool.end().then(() => process.exit(0));
      });
    });
  }
}

main().catch((error) => {
  console.error('[fatal]', error);
  process.exit(1);
});
