import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { AUTH_MODE_HEADER, CSRF_HEADER, SERVED_BY_HEADER } from '@poc/shared';
import { config } from './config.ts';
import { withQueryCounter } from './db/pool.ts';
import { errorHandler } from './http/errors.ts';
import { attachMode } from './middleware/auth.ts';
import { JWT_STRICT_HEADER } from './auth/jwt.strategy.ts';
import { authRouter } from './routes/auth.routes.ts';
import { adminRouter } from './routes/admin.routes.ts';
import { stateRouter } from './routes/state.routes.ts';

export function createApp() {
  const app = express();

  // Behind nginx: without this `req.ip` would always be the balancer and the
  // per-IP rate limit could not tell clients apart.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    cors({
      // Explicit allowlist: with `credentials: true` the spec forbids "*".
      origin: [config.webOrigin],
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', AUTH_MODE_HEADER, CSRF_HEADER, JWT_STRICT_HEADER],
      // Without this the browser hides the header from the frontend.
      exposedHeaders: [SERVED_BY_HEADER],
      maxAge: 600,
    }),
  );

  // Production would use `helmet`.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // A large body is a cheap denial-of-service vector.
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  app.use((req, res, next) => {
    res.setHeader(SERVED_BY_HEADER, config.instanceId);
    withQueryCounter(() => next());
  });

  app.use(attachMode);

  app.use('/api', stateRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);

  app.use(errorHandler);

  return app;
}
