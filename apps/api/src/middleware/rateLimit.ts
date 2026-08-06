/**
 * Per-IP sliding-window rate limit.
 *
 * Complements the per-account lockout: that one stops an attacker hammering a
 * single account, this one stops password spraying across many.
 *
 * The counter lives in process memory ON PURPOSE, as the scalability
 * counter-example: with two instances behind the balancer an attacker gets
 * twice the budget, and a restart wipes it — the exact bug sessions would have
 * if they were kept in memory. The fix is the same: a shared store (Redis
 * INCR + EXPIRE).
 */
import type { RequestHandler } from 'express';
import { ApiError } from '../http/errors.ts';

interface Bucket {
  hits: number[];
}

const buckets = new Map<string, Bucket>();

export function rateLimit(options: { windowSeconds: number; max: number; key?: string }): RequestHandler {
  const windowMs = options.windowSeconds * 1000;

  return (req, _res, next) => {
    const identity = `${options.key ?? req.path}:${req.ip ?? 'unknown'}`;
    const now = Date.now();

    const bucket = buckets.get(identity) ?? { hits: [] };
    bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

    if (bucket.hits.length >= options.max) {
      const oldest = bucket.hits[0] ?? now;
      const retryAfter = Math.ceil((windowMs - (now - oldest)) / 1000);
      buckets.set(identity, bucket);
      return next(
        new ApiError(
          429,
          'rate_limited',
          'Demasiados intentos. Espera unos segundos.',
          `Limite de ${options.max} intentos cada ${options.windowSeconds}s por IP. Ojo: este ` +
            'contador esta en memoria del proceso, no se comparte entre api-1 y api-2.',
          retryAfter,
        ),
      );
    }

    bucket.hits.push(now);
    buckets.set(identity, bucket);
    next();
  };
}

setInterval(() => {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [key, bucket] of buckets) {
    bucket.hits = bucket.hits.filter((t) => t > cutoff);
    if (bucket.hits.length === 0) buckets.delete(key);
  }
}, 60_000).unref();
