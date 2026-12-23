/**
 * The only way the API calls a provider. A user chooses the address, so every
 * request checks what that address resolves to and connects only to what it
 * checked, and nothing that a server answers can send the request anywhere else.
 */
import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import {
  Agent as HttpAgent,
  request as httpRequest,
  type IncomingMessage,
  type RequestOptions,
} from 'node:http';
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

const MAX_HEADER_BYTES = 16 * 1024;
const MAX_BODY_BYTES = 1024 * 1024;
// A name can hold hundreds of addresses, and each one tried is a connection
// attempt that its owner chose. Counted by family, so that many addresses of
// one that cannot be reached do not push the other out.
const MAX_DIALED_PER_FAMILY = 4;

function blockList(type: 'ipv4' | 'ipv6', subnets: string[]): BlockList {
  const list = new BlockList();
  for (const subnet of subnets) {
    const [network, prefix] = subnet.split('/') as [string, string];
    list.addSubnet(network, Number(prefix), type);
  }
  return list;
}

// One list for each address family: a `BlockList` also applies an IPv4 rule to
// the IPv6 form that maps it.

/** IPv4 that is not public unicast. */
const NOT_PUBLIC_V4 = blockList('ipv4', [
  '0.0.0.0/8', // "this network", also unspecified
  '10.0.0.0/8',
  '100.64.0.0/10', // carrier-grade NAT
  '127.0.0.0/8',
  '169.254.0.0/16', // link-local, where cloud metadata lives
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24', // documentation
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15', // benchmarking
  '198.51.100.0/24', // documentation
  '203.0.113.0/24', // documentation
  '224.0.0.0/4', // multicast
  '240.0.0.0/4', // reserved, with the broadcast address
]);

// IPv6 is allowed rather than refused, so that every form that embeds or
// translates to an IPv4 address, and every range not yet in use, is refused.
const GLOBAL_UNICAST_V6 = blockList('ipv6', ['2000::/3']);
const SPECIAL_V6 = blockList('ipv6', [
  '2001::/23', // protocol assignments, with Teredo
  '2001:db8::/32', // documentation
  '2002::/16', // 6to4
  '3fff::/20', // documentation
]);

/** Where a listed http origin may connect. */
const PRIVATE_V4 = blockList('ipv4', [
  '127.0.0.0/8',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
]);
const PRIVATE_V6 = blockList('ipv6', ['::1/128', 'fc00::/7']);

/**
 * What an address has to be: public unicast; private, for http to a listed
 * origin; or anything, for https to a listed origin.
 */
export type AddressRule = 'public' | 'private' | 'any';

export function isAddressAllowed(address: string, rule: AddressRule): boolean {
  const family = isIP(address);
  // A zone such as "%eth0" names a link of this machine.
  if (family === 0 || address.includes('%')) return false;
  if (rule === 'any') return true;
  if (family === 4) {
    return rule === 'private'
      ? PRIVATE_V4.check(address, 'ipv4')
      : !NOT_PUBLIC_V4.check(address, 'ipv4');
  }
  if (rule === 'private') return PRIVATE_V6.check(address, 'ipv6');
  return (
    GLOBAL_UNICAST_V6.check(address, 'ipv6') &&
    !SPECIAL_V6.check(address, 'ipv6')
  );
}

/** Every address of a host name. */
export type Resolve = (host: string) => Promise<readonly string[]>;

const resolveAll: Resolve = async (host) =>
  (await lookup(host, { all: true, verbatim: true })).map(
    ({ address }) => address,
  );

export interface OutboundRequest {
  /** A `base_url` that passed `checkBaseUrl`, with the path of the call. */
  url: string;
  headers: Record<string, string>;
  body: string;
}

export interface OutboundOptions {
  /** The origins that the operator lists (ADR-016). */
  allowedOrigins: readonly string[];
  /**
   * Ends the request. When it ends with a `TimeoutError` the outcome is
   * `timeout`; any other reason is thrown.
   */
  signal: AbortSignal;
  resolve?: Resolve;
}

export type OutboundFailure =
  | 'http_error'
  | 'timeout'
  | 'refused_address'
  | 'schema_mismatch'
  | 'network_error';

/**
 * `body` is the text of a 2xx JSON answer. The body of any other answer is
 * never read.
 */
export type OutboundResult =
  | { ok: true; httpStatus: number; body: string }
  | { ok: false; outcome: OutboundFailure; httpStatus: number | null };

const failed = (
  outcome: OutboundFailure,
  httpStatus: number | null = null,
): OutboundResult => ({ ok: false, outcome, httpStatus });

function isTimeout(reason: unknown): boolean {
  return reason instanceof Error && reason.name === 'TimeoutError';
}

/** Rejects as soon as `signal` ends, which the work itself may not notice. */
function unlessEnded<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const end = () => reject(signal.reason as Error);
    if (signal.aborted) end();
    signal.addEventListener('abort', end, { once: true });
    work.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', end);
    });
  });
}

function ruleFor(
  url: URL,
  allowedOrigins: readonly string[],
): AddressRule | null {
  const listed = allowedOrigins.includes(url.origin);
  if (url.protocol === 'https:') return listed ? 'any' : 'public';
  return url.protocol === 'http:' && listed ? 'private' : null;
}

/** The first addresses of each family, in the order they were given. */
function dialable(addresses: readonly string[]): LookupAddress[] {
  const counts = new Map<number, number>();
  return addresses
    .map((address) => ({ address, family: isIP(address) }))
    .filter(({ family }) => {
      const count = (counts.get(family) ?? 0) + 1;
      counts.set(family, count);
      return count <= MAX_DIALED_PER_FAMILY;
    });
}

/**
 * Sends one POST. It resolves the host once and refuses it unless every address
 * is allowed. Those addresses are tried in turn on a connection of its own, and
 * the request goes out only on the one that opens. It follows no redirect and
 * uses no proxy.
 */
export async function postJson(
  request: OutboundRequest,
  { allowedOrigins, signal, resolve = resolveAll }: OutboundOptions,
): Promise<OutboundResult> {
  const url = new URL(request.url);
  const rule = ruleFor(url, allowedOrigins);
  if (rule === null) return failed('refused_address');
  // Without the brackets that a URL puts around IPv6.
  const host = url.hostname.replace(/^\[|\]$/g, '');

  let addresses: readonly string[];
  try {
    // A host that is an address is checked as it is.
    addresses =
      isIP(host) !== 0 ? [host] : await unlessEnded(resolve(host), signal);
    signal.throwIfAborted();
  } catch (error) {
    if (!signal.aborted) return failed('network_error');
    if (isTimeout(signal.reason)) return failed('timeout');
    throw signal.reason ?? error;
  }
  if (addresses.length === 0) return failed('network_error');
  if (!addresses.every((each) => isAddressAllowed(each, rule))) {
    return failed('refused_address');
  }
  return send(url, host, dialable(addresses), request, signal);
}

function send(
  url: URL,
  host: string,
  checked: LookupAddress[],
  { headers, body }: OutboundRequest,
  signal: AbortSignal,
): Promise<OutboundResult> {
  const secure = url.protocol === 'https:';
  // The addresses that were checked, whatever the name resolves to by now. The
  // runtime does not call this for a host that is an address, which was checked
  // as is.
  const pinned: LookupFunction = (_host, options, callback) => {
    if (options.all) callback(null, checked);
    else callback(null, checked[0]!.address, checked[0]!.family);
  };
  // A new agent for each request: a connection that is kept could be used
  // again without a check. Only the global agent reads proxy settings.
  const agent = secure
    ? new HttpsAgent({ keepAlive: false })
    : new HttpAgent({ keepAlive: false });
  const options: RequestOptions & {
    autoSelectFamily?: boolean;
    rejectUnauthorized?: boolean;
  } = {
    method: 'POST',
    // The name, so that `Host`, SNI, and the certificate check use it.
    hostname: host,
    port: url.port === '' ? (secure ? 443 : 80) : Number(url.port),
    path: url.pathname,
    headers: {
      ...headers,
      accept: 'application/json',
      // A compressed body could grow past the limit.
      'accept-encoding': 'identity',
      'content-length': String(Buffer.byteLength(body)),
    },
    agent,
    lookup: pinned,
    // The checked addresses are tried one at a time until one connects, and the
    // request is written only there. Set here, so that no process-wide setting
    // leaves only the first.
    autoSelectFamily: true,
    maxHeaderSize: MAX_HEADER_BYTES,
    // Also when the environment turns the check off.
    ...(secure && { rejectUnauthorized: true }),
  };

  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (finish: () => void) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      sent.destroy();
      agent.destroy();
      finish();
    };
    const answer = (result: OutboundResult) => settle(() => resolve(result));
    const onAbort = () => {
      if (isTimeout(signal.reason)) answer(failed('timeout'));
      else settle(() => reject(signal.reason as Error));
    };

    const sent = (secure ? httpsRequest : httpRequest)(options);
    let responded = false;
    sent.on('response', (response: IncomingMessage) => {
      responded = true;
      const status = response.statusCode ?? 0;
      // A redirect too: its target would get the key.
      if (status < 200 || status > 299) {
        answer(failed('http_error', status));
        return;
      }
      const type = response.headers['content-type'] ?? '';
      const encoding = response.headers['content-encoding'] ?? 'identity';
      if (
        !/^application\/json\s*(;|$)/i.test(type) ||
        encoding !== 'identity'
      ) {
        answer(failed('schema_mismatch', status));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) answer(failed('schema_mismatch', status));
        else chunks.push(chunk);
      });
      response.on('end', () => {
        if (!response.complete) {
          answer(failed('network_error', status));
          return;
        }
        try {
          const text = new TextDecoder('utf-8', { fatal: true }).decode(
            Buffer.concat(chunks),
          );
          answer({ ok: true, httpStatus: status, body: text });
        } catch {
          answer(failed('schema_mismatch', status));
        }
      });
      response.on('error', () => answer(failed('network_error', status)));
      // After "end", or alone when the body is cut off.
      response.on('close', () => answer(failed('network_error', status)));
    });
    // DNS, connection, TLS, and header errors. Their messages can quote what a
    // server sent, so they are dropped.
    sent.on('error', () => answer(failed('network_error')));
    // Also when the connection ends without either event, as after a "101".
    sent.on('close', () => {
      if (!responded) answer(failed('network_error'));
    });

    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener('abort', onAbort, { once: true });
    sent.end(body);
  });
}
