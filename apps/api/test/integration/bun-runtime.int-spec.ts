/**
 * What the API relies on from Bun (ADR-101). The unit tests run on Node.js, so
 * the guard of ADR-019 on Bun's own `node:http` is checked here.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { postJson } from '../../src/ai/outbound.js';

/** A server that answers with its own name, and keeps connections open. */
async function serve(name: string, host: string, port: number) {
  const server = createServer((request, response) => {
    request.resume();
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(name));
  });
  server.keepAliveTimeout = 60_000;
  await new Promise<void>((done) => server.listen(port, host, done));
  return server;
}

describe('the API on Bun', () => {
  const servers: Server[] = [];
  let origin: string;

  beforeAll(async () => {
    const first = await serve('first', '127.0.0.1', 0);
    const { port } = first.address() as AddressInfo;
    servers.push(first, await serve('second', '127.0.0.2', port));
    origin = `http://provider.test:${port}`;
  });
  afterAll(() => {
    for (const server of servers) {
      server.closeAllConnections();
      server.close();
    }
  });

  const post = (address: string) =>
    postJson(
      { url: `${origin}/v1`, headers: {}, body: '{}' },
      {
        allowedOrigins: [origin],
        signal: AbortSignal.timeout(5000),
        resolve: async () => [address],
      },
    );

  it('is what runs these tests', () => {
    expect(process.versions.bun).toBeDefined();
  });

  // A connection kept from an earlier request would skip the address check.
  it('connects each request to the address that was checked for it', async () => {
    await expect(post('127.0.0.1')).resolves.toMatchObject({ body: '"first"' });
    await expect(post('127.0.0.2')).resolves.toMatchObject({
      body: '"second"',
    });
    await expect(post('127.0.0.3')).resolves.toMatchObject({
      outcome: 'network_error',
    });
  });
});
