import { isIP } from 'node:net';

// A scheme and "//", a host part without user info, then at most a path. Checked
// on the text as written, because `new URL` drops an empty user info, and takes
// the host from the path when the host part is empty.
const SHAPE = /^https?:\/\/[^/@]+(?:\/.*)?$/i;
// Printable ASCII, without the characters that start a query or a fragment, which
// `new URL` keeps no trace of when nothing follows them, and without "\", which
// it reads as "/".
const CHARACTERS = /^[!"$->@-[\]-~]+$/;
// A DNS name: labels of lowercase letters, digits, and inner hyphens, with an
// international name in punycode. `new URL` keeps other characters too.
const LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const HOST_NAME = new RegExp(`^${LABEL}(?:\\.${LABEL})*$`);
const MAX_HOST_NAME = 253;

/**
 * The form in which a provider's `base_url` is stored and compared, or null when
 * it may not be saved or called. This is all that can be checked without
 * resolving the host: each call to the provider checks the addresses it
 * resolves to.
 */
export function checkBaseUrl(
  input: string,
  allowedOrigins: readonly string[],
): string | null {
  if (!CHARACTERS.test(input) || !SHAPE.test(input)) return null;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.username !== '' || url.password !== '') return null;
  if (!allowedOrigins.includes(url.origin)) {
    if (url.protocol !== 'https:') return null;
    // `new URL` has turned every way of writing an IPv4 address into the usual
    // one, and puts an IPv6 address in brackets.
    if (isIP(url.hostname.replace(/^\[|\]$/g, '')) !== 0) return null;
    if (url.hostname.length > MAX_HOST_NAME) return null;
    if (!HOST_NAME.test(url.hostname)) return null;
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}
