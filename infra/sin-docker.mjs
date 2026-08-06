/**
 * Fallback: the same topology without Docker.
 *
 *   node infra/sin-docker.mjs
 *
 * Two API instances (4001, 4002) plus a round-robin balancer on 8080, matching
 * the nginx setup. Needs only a reachable Postgres, taken from DATABASE_URL.
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'apps', 'api');

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgres://poc:poc_password_dev@localhost:5433/poc_auth';
const GATEWAY_PORT = Number(process.env.GATEWAY_PORT ?? 8080);
const INSTANCES = [
  { id: 'api-1', port: 4001 },
  { id: 'api-2', port: 4002 },
];

// API instances
const processes = INSTANCES.map(({ id, port }) =>
  spawn('npx', ['tsx', 'watch', '--clear-screen=false', 'src/server.ts'], {
    cwd: apiDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      INSTANCE_ID: id,
      PORT: String(port),
      DATABASE_URL,
      WEB_ORIGIN: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
    },
  }),
);

// Round-robin balancer, deliberately without sticky sessions.
let next = 0;

const gateway = http.createServer((request, response) => {
  const target = INSTANCES[next % INSTANCES.length];
  next += 1;

  const proxy = http.request(
    {
      host: '127.0.0.1',
      port: target.port,
      path: request.url,
      method: request.method,
      headers: { ...request.headers, host: `localhost:${target.port}` },
    },
    (upstreamResponse) => {
      response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
      upstreamResponse.pipe(response);
    },
  );

  proxy.on('error', () => {
    // Retry on the other instance when the chosen one is down.
    const fallback = INSTANCES[(next + 1) % INSTANCES.length];
    const retry = http.request(
      {
        host: '127.0.0.1',
        port: fallback.port,
        path: request.url,
        method: request.method,
        headers: { ...request.headers, host: `localhost:${fallback.port}` },
      },
      (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      },
    );
    retry.on('error', () => {
      response.writeHead(502).end('No instances available');
    });
    request.pipe(retry);
  });

  request.pipe(proxy);
});

gateway.listen(GATEWAY_PORT, () => {
  console.log(`[gateway] balancing :${GATEWAY_PORT} -> ${INSTANCES.map((i) => i.port).join(', ')}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    processes.forEach((p) => p.kill());
    gateway.close(() => process.exit(0));
  });
}
