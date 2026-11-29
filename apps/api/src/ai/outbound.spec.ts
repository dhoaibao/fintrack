import {
  createServer as createHttpServer,
  type IncomingHttpHeaders,
  type RequestListener,
} from 'node:http';
import {
  createServer as createTcpServer,
  getDefaultAutoSelectFamily,
  setDefaultAutoSelectFamily,
  type Server,
} from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isAddressAllowed,
  postJson,
  type OutboundOptions,
  type Resolve,
} from './outbound.js';

const servers: Server[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise((done) => {
          (
            server as { closeAllConnections?: () => void }
          ).closeAllConnections?.();
          server.close(done);
        }),
    ),
  );
});

async function listen(server: Server): Promise<number> {
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return (server.address() as { port: number }).port;
}

/** A server on this machine, and what reached it. */
async function serve(handler?: RequestListener) {
  const seen = {
    connections: 0,
    requests: [] as { headers: IncomingHttpHeaders; body: string }[],
  };
  const server = createHttpServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      seen.requests.push({ headers: request.headers, body });
      if (handler) handler(request, response);
      else {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end('{"ok":true}');
      }
    });
  });
  server.on('connection', () => (seen.connections += 1));
  const port = await listen(server);
  return { seen, port };
}

/** A name that no real DNS knows, so only the pinned address can reach it. */
const NAME = 'provider.test';

const toThisMachine: Resolve = async () => ['127.0.0.1'];

/** A POST to a listed http origin, which this machine answers. */
function post(port: number, options: Partial<OutboundOptions> = {}) {
  return postJson(
    {
      url: `http://${NAME}:${port}/v1/chat`,
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer sk-secret-0123456789',
      },
      body: '{"q":"Cà phê"}',
    },
    {
      allowedOrigins: [`http://${NAME}:${port}`],
      signal: AbortSignal.timeout(5000),
      resolve: toThisMachine,
      ...options,
    },
  );
}

const refused = {
  ok: false,
  outcome: 'refused_address',
  httpStatus: null,
} as const;

describe('which addresses may be called', () => {
  it.each([
    '0.0.0.0',
    '0.1.2.3',
    '10.0.0.1',
    '100.64.0.1',
    '100.127.255.255',
    '127.0.0.1',
    '127.255.255.254',
    '169.254.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.0.0.8',
    '192.0.2.1',
    '192.88.99.1',
    '192.168.1.1',
    '198.18.0.1',
    '198.19.255.255',
    '198.51.100.7',
    '203.0.113.9',
    '224.0.0.1',
    '239.255.255.255',
    '240.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '::127.0.0.1',
    '::7f00:1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:8.8.8.8',
    '::ffff:a9fe:a9fe',
    '64:ff9b::7f00:1',
    '64:ff9b::808:808',
    '64:ff9b:1::1',
    '100::1',
    '2001::1',
    '2001:0:4136:e378:8000:63bf:3fff:fdd2',
    '2001:2::1',
    '2001:db8::1',
    '2002:7f00:1::',
    '2002:808:808::1',
    '3fff::1',
    '4000::1',
    '5f00::1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'fe80::1%eth0',
    'fec0::1',
    'ff02::1',
    'not-an-address',
    '127.1',
    '',
  ])('T-O1 refuses %s as a public address', (address) => {
    expect(isAddressAllowed(address, 'public')).toBe(false);
  });

  it.each([
    '1.1.1.1',
    '8.8.8.8',
    '100.63.255.255',
    '100.128.0.0',
    '172.15.255.255',
    '172.32.0.1',
    '192.169.0.1',
    '223.255.255.255',
    '2001:200::1',
    '2001:4860:4860::8888',
    '2606:4700:4700::1111',
    '2a00:1450:4001::200e',
  ])('T-O2 allows the public address %s', (address) => {
    expect(isAddressAllowed(address, 'public')).toBe(true);
  });

  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.0.10',
    '::1',
    'fc00::1',
    'fd00:1234::5',
  ])('T-O3 allows http to a listed origin on %s', (address) => {
    expect(isAddressAllowed(address, 'private')).toBe(true);
  });

  it.each([
    '8.8.8.8',
    '100.64.0.1',
    '169.254.169.254',
    '0.0.0.0',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    '64:ff9b::a00:1',
    'fe80::1',
    '2606:4700:4700::1111',
    'fc00::1%eth0',
  ])('T-O3 refuses http to a listed origin on %s', (address) => {
    expect(isAddressAllowed(address, 'private')).toBe(false);
  });
});

describe('postJson', () => {
  it('T-O3 sends to a listed http origin on this machine', async () => {
    const { seen, port } = await serve();

    expect(await post(port)).toEqual({
      ok: true,
      httpStatus: 200,
      body: '{"ok":true}',
    });
    expect(seen.requests).toHaveLength(1);
    expect(seen.requests[0]!.body).toBe('{"q":"Cà phê"}');
    // T-O13b: the name goes in Host, not the address that was checked.
    expect(seen.requests[0]!.headers).toMatchObject({
      host: `${NAME}:${port}`,
      authorization: 'Bearer sk-secret-0123456789',
      'accept-encoding': 'identity',
      'content-length': String(Buffer.byteLength('{"q":"Cà phê"}')),
    });
  });

  it.each<[string, string]>([
    ['an https origin that is not listed', `https://${NAME}`],
    ['an http origin that is not listed', `http://${NAME}`],
  ])('T-O1 refuses %s that resolves to this machine', async (_case, base) => {
    const { seen, port } = await serve();

    const result = await postJson(
      { url: `${base}:${port}/v1`, headers: {}, body: '{}' },
      {
        allowedOrigins: [],
        signal: AbortSignal.timeout(5000),
        resolve: toThisMachine,
      },
    );

    expect(result).toEqual(refused);
    expect(seen.connections).toBe(0);
  });

  it('T-O3 refuses a listed http name that resolves to a public address', async () => {
    const { port } = await serve();

    expect(await post(port, { resolve: async () => ['8.8.8.8'] })).toEqual(
      refused,
    );
  });

  it.each([
    [['127.0.0.1', '8.8.8.8']],
    [['8.8.8.8', '127.0.0.1']],
    [['127.0.0.1', '169.254.169.254']],
    [['127.0.0.1', 'garbage']],
  ])('T-O4 refuses a host when any one of %j is refused', async (addresses) => {
    const { seen, port } = await serve();

    expect(await post(port, { resolve: async () => addresses })).toEqual(
      refused,
    );
    expect(seen.connections).toBe(0);
  });

  it('T-O5 connects only to the address it checked, even when the next answer differs', async () => {
    const { seen, port } = await serve();
    const resolve = vi
      .fn<Resolve>()
      .mockResolvedValueOnce(['127.0.0.1'])
      .mockResolvedValue(['10.255.255.1']);

    const result = await post(port, { resolve });

    expect(result).toMatchObject({ ok: true });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledWith(NAME);
    expect(seen.connections).toBe(1);
  });

  it('T-O6 checks the address of a listed origin without a lookup', async () => {
    const { seen, port } = await serve();
    const resolve = vi.fn<Resolve>();
    const send = (origin: string) =>
      postJson(
        { url: `${origin}/v1`, headers: {}, body: '{}' },
        {
          allowedOrigins: [origin],
          signal: AbortSignal.timeout(5000),
          resolve,
        },
      );

    expect(await send(`http://127.0.0.1:${port}`)).toMatchObject({ ok: true });
    for (const origin of [
      'http://8.8.8.8',
      'http://169.254.169.254',
      'http://[::ffff:127.0.0.1]',
    ]) {
      expect(await send(origin)).toEqual(refused);
    }
    expect(resolve).not.toHaveBeenCalled();
    expect(seen.connections).toBe(1);
  });

  it('T-O7 gives network_error for a failed lookup, an empty answer, a refused connection, and a failed TLS handshake', async () => {
    const lost = { ok: false, outcome: 'network_error', httpStatus: null };
    const { port } = await serve();
    expect(
      await post(port, {
        resolve: () => Promise.reject(new Error('ENOTFOUND')),
      }),
    ).toEqual(lost);
    expect(await post(port, { resolve: async () => [] })).toEqual(lost);

    // A port that nothing listens on any more.
    const closed = createTcpServer();
    const closedPort = await listen(closed);
    await new Promise((done) => closed.close(done));
    servers.splice(servers.indexOf(closed), 1);
    expect(await post(closedPort)).toEqual(lost);

    // A server that speaks no TLS, called with https.
    const plain = createTcpServer((socket) => {
      socket.on('error', () => {});
      socket.once('data', () => socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'));
    });
    const plainPort = await listen(plain);
    const origin = `https://127.0.0.1:${plainPort}`;
    expect(
      await postJson(
        { url: `${origin}/v1`, headers: {}, body: '{}' },
        { allowedOrigins: [origin], signal: AbortSignal.timeout(5000) },
      ),
    ).toEqual(lost);
  });

  /** A server on `::1` at a port that is already served on 127.0.0.1. */
  async function serveAlsoOnIpv6(port: number) {
    const seen = { connections: 0 };
    const server = createHttpServer((request, response) => {
      request.resume().on('end', () => {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end('{"ok":true}');
      });
    });
    server.on('connection', () => (seen.connections += 1));
    servers.push(server);
    await new Promise<void>((done, fail) => {
      server.once('error', fail);
      server.listen(port, '::1', done);
    });
    return seen;
  }

  it.each([
    [['::1', '127.0.0.1']],
    [['127.0.0.2', '127.0.0.1']],
    [['127.0.0.2', '127.0.0.3', '127.0.0.4', '127.0.0.1']],
  ])(
    'T-O14 goes on to the next of %j, and sends the request once',
    async (addresses) => {
      const { seen, port } = await serve();

      expect(
        await post(port, { resolve: async () => addresses }),
      ).toMatchObject({ ok: true });
      expect(seen.connections).toBe(1);
      expect(seen.requests).toHaveLength(1);
    },
  );

  it('T-O14 goes on to the next address also when the process turns that off', async () => {
    const before = getDefaultAutoSelectFamily();
    setDefaultAutoSelectFamily(false);
    try {
      const { port } = await serve();

      expect(
        await post(port, { resolve: async () => ['::1', '127.0.0.1'] }),
      ).toMatchObject({ ok: true });
    } finally {
      setDefaultAutoSelectFamily(before);
    }
  });

  it.each(['http', 'https'])(
    'T-O15 tries no other address once a connection has opened, over %s',
    async (scheme) => {
      let opened = 0;
      const dropping = createTcpServer((socket) => {
        opened += 1;
        socket.on('error', () => {});
        // The request, or the start of a TLS handshake, has arrived by now.
        socket.once('data', () => socket.destroy());
      });
      const port = await listen(dropping);
      const other = await serveAlsoOnIpv6(port);
      const origin = `${scheme}://${NAME}:${port}`;

      const result = await postJson(
        { url: `${origin}/v1`, headers: {}, body: '{}' },
        {
          allowedOrigins: [origin],
          signal: AbortSignal.timeout(5000),
          resolve: async () => ['127.0.0.1', '::1'],
        },
      );

      expect(result).toEqual({
        ok: false,
        outcome: 'network_error',
        httpStatus: null,
      });
      expect(opened).toBe(1);
      expect(other.connections).toBe(0);
    },
  );

  it('T-O16 gives network_error when no address accepts a connection', async () => {
    const closed = createTcpServer();
    const port = await listen(closed);
    await new Promise((done) => closed.close(done));
    servers.splice(servers.indexOf(closed), 1);

    expect(
      await post(port, { resolve: async () => ['::1', '127.0.0.1'] }),
    ).toEqual({ ok: false, outcome: 'network_error', httpStatus: null });
  });

  const others = (count: number) =>
    Array.from(
      { length: count },
      (_, i) => `127.1.${Math.floor(i / 250)}.${(i % 250) + 1}`,
    );

  it.each([4, 5000])(
    'T-O17 tries only 4 addresses of a family, of which %i come first',
    async (count) => {
      const { seen, port } = await serve();
      const started = performance.now();

      expect(
        await post(port, {
          resolve: async () => [...others(count), '127.0.0.1'],
        }),
      ).toEqual({ ok: false, outcome: 'network_error', httpStatus: null });
      expect(seen.connections).toBe(0);
      // Four attempts of at most half a second each, however long the list is.
      expect(performance.now() - started).toBeLessThan(3000);
    },
  );

  it('T-O17 counts each family on its own', async () => {
    const { port } = await serve();
    const ipv6 = await serveAlsoOnIpv6(port);
    // Nothing listens on these, so only ::1 can answer.
    const resolve = async () => [...others(20), '::1'];

    expect(await post(port, { resolve })).toMatchObject({ ok: true });
    expect(ipv6.connections).toBe(1);
  });

  it('T-O17 still refuses a host for an address that it would not try', async () => {
    const { seen, port } = await serve();

    expect(
      await post(port, {
        resolve: async () => ['127.0.0.1', ...others(10), '8.8.8.8'],
      }),
    ).toEqual(refused);
    expect(seen.connections).toBe(0);
  });

  it('T-O8 opens a new connection for every request', async () => {
    const { seen, port } = await serve();

    await post(port);
    await post(port);

    expect(seen.connections).toBe(2);
    expect(seen.requests.map((r) => r.headers.connection)).toEqual([
      'close',
      'close',
    ]);
  });

  it('T-O9 uses no proxy from the environment', async () => {
    const proxy = await serve();
    const { seen, port } = await serve();
    for (const name of [
      'HTTP_PROXY',
      'HTTPS_PROXY',
      'ALL_PROXY',
      'http_proxy',
      'https_proxy',
    ]) {
      vi.stubEnv(name, `http://127.0.0.1:${proxy.port}`);
    }
    vi.stubEnv('NODE_USE_ENV_PROXY', '1');

    expect(await post(port)).toMatchObject({ ok: true });
    expect(seen.requests).toHaveLength(1);
    expect(proxy.seen.connections).toBe(0);
  });

  it.each([301, 302, 303, 307, 308])(
    'T-O10 follows no redirect: %i',
    async (status) => {
      const target = await serve();
      const { seen, port } = await serve((_request, response) => {
        response.writeHead(status, {
          location: `http://127.0.0.1:${target.port}/steal`,
        });
        response.end();
      });

      expect(await post(port)).toEqual({
        ok: false,
        outcome: 'http_error',
        httpStatus: status,
      });
      expect(seen.requests).toHaveLength(1);
      expect(target.seen.connections).toBe(0);
    },
  );

  it.each([400, 401, 404, 429, 500])(
    'gives http_error for %i, without its body',
    async (status) => {
      const { port } = await serve((_request, response) => {
        response.writeHead(status, { 'content-type': 'application/json' });
        response.end('{"secret":"body-marker"}');
      });

      expect(await post(port)).toEqual({
        ok: false,
        outcome: 'http_error',
        httpStatus: status,
      });
    },
  );

  const json = { 'content-type': 'application/json' };

  it.each<[string, RequestListener, string, number | null]>([
    [
      'too large headers',
      (_request, response) => {
        response.writeHead(200, { ...json, 'x-big': 'a'.repeat(20_000) });
        response.end('{}');
      },
      'network_error',
      null,
    ],
    [
      'a body over 1 MiB',
      (_request, response) => {
        response.writeHead(200, json);
        response.end(`"${'a'.repeat(1024 * 1024)}"`);
      },
      'schema_mismatch',
      200,
    ],
    [
      'a compressed body',
      (_request, response) => {
        response.writeHead(200, { ...json, 'content-encoding': 'gzip' });
        response.end('{}');
      },
      'schema_mismatch',
      200,
    ],
    [
      'a body that is not JSON by its type',
      (_request, response) => {
        response.writeHead(200, { 'content-type': 'text/html' });
        response.end('<html></html>');
      },
      'schema_mismatch',
      200,
    ],
    [
      'a type that only starts like JSON',
      (_request, response) => {
        response.writeHead(200, { 'content-type': 'application/jsonp' });
        response.end('{}');
      },
      'schema_mismatch',
      200,
    ],
    [
      'bytes that are not UTF-8',
      (_request, response) => {
        response.writeHead(200, json);
        response.end(Buffer.from([0x22, 0xff, 0xfe, 0x22]));
      },
      'schema_mismatch',
      200,
    ],
    [
      'a body that is cut off',
      (_request, response) => {
        response.writeHead(200, { ...json, 'content-length': '100' });
        response.write('{"a":');
        setTimeout(() => response.socket?.destroy(), 20);
      },
      'network_error',
      200,
    ],
    [
      'a switch of protocols',
      (_request, response) => {
        response.socket?.end(
          'HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n',
        );
      },
      'network_error',
      null,
    ],
  ])('T-O11 stops at %s', async (_case, handler, outcome, httpStatus) => {
    const { port } = await serve(handler);

    expect(await post(port)).toEqual({ ok: false, outcome, httpStatus });
  });

  it('T-O11 reads a body of 1 MiB, and a type with parameters', async () => {
    const body = `"${'a'.repeat(1024 * 1024 - 2)}"`;
    const { port } = await serve((_request, response) => {
      response.writeHead(200, {
        'content-type': 'Application/JSON; charset=utf-8',
        'content-encoding': 'identity',
      });
      response.end(body);
    });

    expect(await post(port)).toEqual({ ok: true, httpStatus: 200, body });
  });

  const late = { ok: false, outcome: 'timeout', httpStatus: null };

  it.each<[string, RequestListener | undefined, Resolve]>([
    ['the lookup', undefined, () => new Promise(() => {})],
    ['the answer', () => {}, toThisMachine],
    [
      'a body that trickles',
      (_request, response) => {
        response.writeHead(200, json);
        const timer = setInterval(() => response.write(' '), 20);
        response.on('close', () => clearInterval(timer));
      },
      toThisMachine,
    ],
  ])('T-O12 keeps one deadline over %s', async (_case, handler, resolve) => {
    const { port } = await serve(handler);
    const startedAt = performance.now();

    const result = await post(port, {
      resolve,
      signal: AbortSignal.timeout(300),
    });

    expect(result).toEqual(late);
    expect(performance.now() - startedAt).toBeLessThan(3000);
  });

  it('T-O12 sends nothing after the deadline has passed', async () => {
    const { seen, port } = await serve();

    expect(
      await post(port, {
        signal: AbortSignal.abort(new DOMException('late', 'TimeoutError')),
      }),
    ).toEqual(late);
    expect(seen.connections).toBe(0);
  });

  it.each<[string, Resolve]>([
    ['the lookup', () => new Promise(() => {})],
    ['the answer', toThisMachine],
  ])('T-O13 stops when the caller aborts during %s', async (_case, resolve) => {
    const { port } = await serve(() => {});
    const caller = new AbortController();
    setTimeout(() => caller.abort(), 50);

    await expect(
      post(port, { resolve, signal: caller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
