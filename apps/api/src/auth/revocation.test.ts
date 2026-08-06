import { beforeEach, describe, expect, it, vi } from 'vitest';

const sessionRevokeAll = vi.fn();
const jwtRevokeAll = vi.fn();

vi.mock('./session.strategy.ts', () => ({
  sessionStrategy: { revokeAllForUser: (...args: [string, string]) => sessionRevokeAll(...args) },
}));
vi.mock('./jwt.strategy.ts', () => ({
  jwtStrategy: { revokeAllForUser: (...args: [string, string]) => jwtRevokeAll(...args) },
}));

const { revokeEverywhere } = await import('./revocation.ts');

beforeEach(() => {
  sessionRevokeAll.mockReset();
  jwtRevokeAll.mockReset();
});

describe('revokeEverywhere', () => {
  it('runs both strategies for the same user and reason', async () => {
    sessionRevokeAll.mockResolvedValueOnce({
      mode: 'session',
      revoked: ['session:aaaa'],
      effectiveInSeconds: 0,
      explain: '',
    });
    jwtRevokeAll.mockResolvedValueOnce({
      mode: 'jwt',
      revoked: ['refresh:bbbb'],
      effectiveInSeconds: 60,
      explain: '',
    });

    const result = await revokeEverywhere('user-1', 'password_changed');

    expect(sessionRevokeAll).toHaveBeenCalledWith('user-1', 'password_changed');
    expect(jwtRevokeAll).toHaveBeenCalledWith('user-1', 'password_changed');
    expect(result.session.revoked).toEqual(['session:aaaa']);
    expect(result.jwt.revoked).toEqual(['refresh:bbbb']);
  });

  it('worstCaseSeconds is the max of the two effective delays (JWT is the bottleneck)', async () => {
    sessionRevokeAll.mockResolvedValueOnce({
      mode: 'session',
      revoked: [],
      effectiveInSeconds: 0,
      explain: '',
    });
    jwtRevokeAll.mockResolvedValueOnce({
      mode: 'jwt',
      revoked: [],
      effectiveInSeconds: 60,
      explain: '',
    });

    const result = await revokeEverywhere('user-1', 'user_blocked');
    expect(result.worstCaseSeconds).toBe(60);
  });

  it('worstCaseSeconds is 0 when both modes revoke immediately', async () => {
    sessionRevokeAll.mockResolvedValueOnce({
      mode: 'session',
      revoked: [],
      effectiveInSeconds: 0,
      explain: '',
    });
    jwtRevokeAll.mockResolvedValueOnce({ mode: 'jwt', revoked: [], effectiveInSeconds: 0, explain: '' });

    const result = await revokeEverywhere('user-1', 'user_blocked');
    expect(result.worstCaseSeconds).toBe(0);
  });
});
