import { describe, expect, it } from 'vitest';
import { hashPassword, validatePasswordPolicy, verifyPassword } from './password.ts';

describe('hashPassword / verifyPassword', () => {
  it('produces a hash that verifies against the original password', async () => {
    const hash = await hashPassword('Contrasena123');
    await expect(verifyPassword('Contrasena123', hash)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hashPassword('Contrasena123');
    await expect(verifyPassword('OtraClave456', hash)).resolves.toBe(false);
  });

  it('stores the scrypt parameters alongside the hash', async () => {
    const hash = await hashPassword('Contrasena123');
    const parts = hash.split('$');
    expect(parts).toHaveLength(6);
    expect(parts[0]).toBe('scrypt');
    expect(parts[1]).toBe('32768');
    expect(parts[2]).toBe('8');
    expect(parts[3]).toBe('1');
  });

  it('produces a different salt (and hash) on every call', async () => {
    const first = await hashPassword('Contrasena123');
    const second = await hashPassword('Contrasena123');
    expect(first).not.toBe(second);
  });

  it('rejects malformed stored hashes instead of throwing', async () => {
    await expect(verifyPassword('cualquiera', 'no-es-un-hash-valido')).resolves.toBe(false);
  });

  it('rejects a stored hash with the wrong algorithm tag', async () => {
    const hash = await hashPassword('Contrasena123');
    const tampered = hash.replace('scrypt$', 'argon2$');
    await expect(verifyPassword('Contrasena123', tampered)).resolves.toBe(false);
  });
});

describe('validatePasswordPolicy', () => {
  it('accepts a password with upper, lower, digits and enough length', () => {
    expect(validatePasswordPolicy('Contrasena123')).toBeNull();
  });

  it('rejects passwords shorter than 10 characters', () => {
    expect(validatePasswordPolicy('Ab1')).toMatch(/al menos 10/);
  });

  it('rejects passwords longer than 200 characters', () => {
    expect(validatePasswordPolicy('Ab1'.repeat(100))).toMatch(/demasiado larga/);
  });

  it('rejects a password missing an uppercase letter', () => {
    expect(validatePasswordPolicy('contrasena123')).toMatch(/mayusculas/);
  });

  it('rejects a password missing a lowercase letter', () => {
    expect(validatePasswordPolicy('CONTRASENA123')).toMatch(/mayusculas/);
  });

  it('rejects a password missing a digit', () => {
    expect(validatePasswordPolicy('ContrasenaSinNumeros')).toMatch(/mayusculas/);
  });
});
