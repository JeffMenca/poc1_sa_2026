/**
 * Demo users.
 *
 * Seeded from the application rather than init.sql so the hashes are produced
 * by the same code that later verifies them. The advisory lock keeps api-1 and
 * api-2, which boot together, from seeding in parallel.
 */
import { pool } from './pool.ts';
import { hashPassword } from '../security/password.ts';

const DEMO_PASSWORD = 'Usuario1234';
const ADMIN_PASSWORD = 'Admin12345';

const USERS = [
  { email: 'admin@poc.com', nombre: 'Bruno Rios', role: 'admin', password: ADMIN_PASSWORD, status: 'active' },
  { email: 'ana@poc.com', nombre: 'Ana Torres', role: 'usuario', password: DEMO_PASSWORD, status: 'active' },
  { email: 'carla@poc.com', nombre: 'Carla Nunez', role: 'usuario', password: DEMO_PASSWORD, status: 'active' },
  { email: 'diego@poc.com', nombre: 'Diego Paz', role: 'usuario', password: DEMO_PASSWORD, status: 'blocked' },
] as const;

export async function seedDemoUsers(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(918273645)');

    for (const user of USERS) {
      await client.query(
        `INSERT INTO users (email, nombre, password_hash, role, status)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO NOTHING`,
        [user.email, user.nombre, await hashPassword(user.password), user.role, user.status],
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export const DEMO_CREDENTIALS = {
  admin: { email: 'admin@poc.com', password: ADMIN_PASSWORD },
  usuario: { email: 'ana@poc.com', password: DEMO_PASSWORD },
  bloqueado: { email: 'diego@poc.com', password: DEMO_PASSWORD },
};
