import { describe, expect, it } from 'vitest';
import { checkBaseUrl } from './base-url.js';

const check = (input: string, allowed: string[] = []) =>
  checkBaseUrl(input, allowed);

describe('checkBaseUrl', () => {
  it.each<[string, string]>([
    ['https://api.openai.com/v1', 'https://api.openai.com/v1'],
    ['https://api.anthropic.com', 'https://api.anthropic.com'],
    ['HTTPS://Api.OpenAI.com:443/v1/', 'https://api.openai.com/v1'],
    ['https://api.openai.com/', 'https://api.openai.com'],
    ['https://api.openai.com/v1///', 'https://api.openai.com/v1'],
    ['https://llm.example:8443/Api/V1', 'https://llm.example:8443/Api/V1'],
    ['https://llm.example/a/../v1', 'https://llm.example/v1'],
    ['https://llm.example/user@host', 'https://llm.example/user@host'],
    // A name, whatever it resolves to: that is checked when it is called.
    ['https://127.0.0.1.nip.io/v1', 'https://127.0.0.1.nip.io/v1'],
    ['https://localhost/v1', 'https://localhost/v1'],
  ])('keeps %s as %s', (input, stored) => {
    expect(check(input)).toBe(stored);
    // What is stored passes again, unchanged.
    expect(check(stored)).toBe(stored);
  });

  it.each([
    'https://127.0.0.1',
    'https://8.8.8.8/v1',
    'https://2130706433/v1',
    'https://0x7f000001/v1',
    'https://0x7f.1/v1',
    'https://0177.0.0.1/v1',
    'https://127.1/v1',
    'https://127.0.0.1./v1',
    'https://%31%32%37.0.0.1/v1',
    'https://１２７.0.0.1/v1',
    'https://127。0。0。1/v1',
    'https://[::1]/v1',
    'https://[::]/v1',
    'https://[::ffff:127.0.0.1]/v1',
    'https://[::ffff:7f00:1]/v1',
    'https://[2606:4700::1111]:8443/v1',
    'https://[fe80::1%25eth0]/v1',
    'https://1.2.3.4.5/v1',
    'https://0/v1',
  ])('refuses the IP host in %s', (input) => {
    expect(check(input)).toBeNull();
  });

  it.each([
    'https://user@llm.example/v1',
    'https://user:hunter2@llm.example/v1',
    'https://@llm.example/v1',
    'https://:@llm.example/v1',
    'https:///user@llm.example',
    'https:///llm.example',
    'https:/llm.example',
    'https:llm.example',
    'https:\\\\llm.example',
    'https://llm.example\\@evil.example',
    'https://llm.example/v1?',
    'https://llm.example/v1?key=1',
    'https://llm.example/v1#',
    'https://llm.example/v1#top',
    'https://llm.example#',
    'https://llm .example/v1',
    ' https://llm.example/v1',
    'https://llm.example/v1\n',
    'https://llm.ex\tample/v1',
    'https://münchen.example/v1',
    'https://llm.example:99999/v1',
    'https://',
    'llm.example/v1',
    '//llm.example/v1',
    'ftp://llm.example/v1',
    'file:///etc/passwd',
    '',
  ])('refuses %j', (input) => {
    expect(check(input)).toBeNull();
  });

  it.each([
    'https://llm_host.example/v1',
    'https://llm.exa"mple/v1',
    "https://llm.exa'mple/v1",
    'https://llm.exa`mple/v1',
    'https://llm.{x}.example/v1',
    'https://llm!.example/v1',
    'https://llm.example./v1',
    'https://llm..example/v1',
    'https://.llm.example/v1',
    'https://-llm.example/v1',
    'https://llm-.example/v1',
    `https://${'a'.repeat(64)}.example/v1`,
    `https://${`${'a'.repeat(63)}.`.repeat(4)}example/v1`,
  ])('refuses the host that is not a DNS name in %s', (input) => {
    expect(check(input)).toBeNull();
  });

  it.each([
    'https://xn--mnchen-3ya.example/v1',
    'https://a-1.b2.example/v1',
    `https://${'a'.repeat(63)}.example/v1`,
  ])('keeps the DNS name in %s', (input) => {
    expect(check(input)).toBe(input);
  });

  it('keeps a listed host whatever its name', () => {
    expect(check('http://my_ollama:11434', ['http://my_ollama:11434'])).toBe(
      'http://my_ollama:11434',
    );
  });

  it('refuses http for an origin that is not listed', () => {
    expect(check('http://llm.example/v1')).toBeNull();
    expect(check('http://localhost:11434/v1')).toBeNull();
    expect(
      check('http://127.0.0.1:11435/v1', ['http://127.0.0.1:11434']),
    ).toBeNull();
    // Listing the http origin says nothing about https, or the other way.
    expect(
      check('https://127.0.0.1:11434/v1', ['http://127.0.0.1:11434']),
    ).toBeNull();
  });

  it.each<[string, string, string]>([
    [
      'http://127.0.0.1:11434/v1/',
      'http://127.0.0.1:11434',
      'http://127.0.0.1:11434/v1',
    ],
    // Another way of writing the listed address.
    [
      'http://0x7f000001:11434/v1',
      'http://127.0.0.1:11434',
      'http://127.0.0.1:11434/v1',
    ],
    ['http://[::1]:11434', 'http://[::1]:11434', 'http://[::1]:11434'],
    ['http://ollama:11434', 'http://ollama:11434', 'http://ollama:11434'],
    ['https://10.0.0.5/v1', 'https://10.0.0.5', 'https://10.0.0.5/v1'],
  ])('allows %s when %s is listed', (input, origin, stored) => {
    expect(check(input, [origin])).toBe(stored);
  });

  it('still refuses user info and a query on a listed origin', () => {
    const allowed = ['http://127.0.0.1:11434'];
    expect(check('http://user@127.0.0.1:11434', allowed)).toBeNull();
    expect(check('http://127.0.0.1:11434/v1?a=1', allowed)).toBeNull();
  });
});
