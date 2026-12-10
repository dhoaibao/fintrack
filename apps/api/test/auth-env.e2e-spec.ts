import { describe, expect, it } from 'vitest';
import { loadAiEnv, loadAuthEnv, loadEnv } from '../src/config/env.js';

const validAuthEnv = {
  BETTER_AUTH_SECRET: 'secret-value-that-is-over-32-characters',
  BETTER_AUTH_URL: 'http://localhost:3000',
  BREVO_API_KEY: 'xkeysib-secret-value',
  EMAIL_FROM: 'noreply@fintrack.vn',
};

describe('loadAuthEnv', () => {
  it('accepts valid auth and email environment variables with dev trusted origins by default', () => {
    expect(loadAuthEnv(validAuthEnv)).toEqual({
      ...validAuthEnv,
      TRUSTED_ORIGINS: ['http://localhost:5173', 'http://127.0.0.1:5173'],
      ADMIN_ORIGIN: null,
      google: null,
    });
  });

  it('defaults TRUSTED_ORIGINS to an empty list in production when unset', () => {
    expect(loadAuthEnv({ ...validAuthEnv, NODE_ENV: 'production' })).toEqual({
      ...validAuthEnv,
      TRUSTED_ORIGINS: [],
      ADMIN_ORIGIN: null,
      google: null,
    });
  });

  it('treats blank Google settings as disabled', () => {
    expect(
      loadAuthEnv({
        ...validAuthEnv,
        GOOGLE_CLIENT_ID: '',
        GOOGLE_CLIENT_SECRET: ' ',
      }).google,
    ).toBeNull();
  });

  it('enables Google only with both settings', () => {
    expect(
      loadAuthEnv({
        ...validAuthEnv,
        GOOGLE_CLIENT_ID: 'client',
        GOOGLE_CLIENT_SECRET: 'dummy-value',
      }).google,
    ).toEqual({
      clientId: 'client',
      clientSecret: 'dummy-value',
    });
  });

  it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'])(
    'rejects a lone %s without quoting its value',
    (key) => {
      const load = () => loadAuthEnv({ ...validAuthEnv, [key]: 'dummy-value' });
      expect(load).toThrow(
        'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together',
      );
      expect(load).not.toThrow('dummy-value');
    },
  );

  it('parses comma-separated TRUSTED_ORIGINS entries', () => {
    expect(
      loadAuthEnv({
        ...validAuthEnv,
        NODE_ENV: 'production',
        TRUSTED_ORIGINS: 'https://app.fintrack.vn, http://localhost:5173',
      }).TRUSTED_ORIGINS,
    ).toEqual(['https://app.fintrack.vn', 'http://localhost:5173']);

    expect(
      loadAuthEnv({ ...validAuthEnv, TRUSTED_ORIGINS: '   ' }).TRUSTED_ORIGINS,
    ).toEqual([]);
  });

  it.each([
    'ftp://localhost:5173',
    'http://localhost:5173/app',
    'https://app.example,ftp://x',
    'https://user:hunter2@app.example',
    'https://app.example,',
  ])('rejects invalid TRUSTED_ORIGINS (%s) without quoting values', (value) => {
    const load = () => loadAuthEnv({ ...validAuthEnv, TRUSTED_ORIGINS: value });

    expect(load).toThrow(
      'TRUSTED_ORIGINS must be a comma-separated list of http(s) origin URLs',
    );
    expect(load).not.toThrow('hunter2');
    expect(load).not.toThrow(value);
  });

  it('reads ADMIN_ORIGIN, and treats a blank one as unset', () => {
    expect(
      loadAuthEnv({
        ...validAuthEnv,
        ADMIN_ORIGIN: ' https://admin.fintrack.vn ',
      }).ADMIN_ORIGIN,
    ).toBe('https://admin.fintrack.vn');
    expect(
      loadAuthEnv({ ...validAuthEnv, ADMIN_ORIGIN: '  ' }).ADMIN_ORIGIN,
    ).toBeNull();
  });

  it.each([
    'admin.fintrack.vn',
    'https://admin.fintrack.vn/',
    'https://admin.fintrack.vn/app',
    'https://user:hunter2@admin.fintrack.vn',
  ])('rejects invalid ADMIN_ORIGIN (%s) without quoting it', (value) => {
    const load = () => loadAuthEnv({ ...validAuthEnv, ADMIN_ORIGIN: value });

    expect(load).toThrow('ADMIN_ORIGIN must be an http(s) origin URL');
    expect(load).not.toThrow(value);
    expect(load).not.toThrow('hunter2');
  });

  it.each([validAuthEnv.BETTER_AUTH_URL, 'https://app.fintrack.vn'])(
    'rejects ADMIN_ORIGIN %s, which the main app already uses',
    (value) => {
      const load = () =>
        loadAuthEnv({
          ...validAuthEnv,
          TRUSTED_ORIGINS: 'https://app.fintrack.vn',
          ADMIN_ORIGIN: value,
        });

      expect(load).toThrow(
        'ADMIN_ORIGIN must differ from BETTER_AUTH_URL and TRUSTED_ORIGINS',
      );
    },
  );

  it('requires every auth and email variable when missing', () => {
    const load = () => loadAuthEnv({});

    expect(load).toThrow('BETTER_AUTH_SECRET is required');
    expect(load).toThrow('BETTER_AUTH_URL is required');
    expect(load).toThrow('BREVO_API_KEY is required');
    expect(load).toThrow('EMAIL_FROM is required');
  });

  it('rejects a short BETTER_AUTH_SECRET without quoting its value', () => {
    const secret = 'too-short-secret-hunter2';
    const load = () =>
      loadAuthEnv({ ...validAuthEnv, BETTER_AUTH_SECRET: secret });

    expect(load).toThrow('BETTER_AUTH_SECRET must be at least 32 characters');
    expect(load).not.toThrow(secret);
  });

  it.each([
    'localhost:3000',
    'ftp://localhost:3000',
    'http://localhost:3000/',
    'http://localhost:3000/api',
    'http://localhost:3000?a=1',
    'http://localhost:3000#hash',
    'http://user:hunter2@localhost:3000',
  ])('rejects invalid BETTER_AUTH_URL (%s) without quoting it', (url) => {
    const load = () => loadAuthEnv({ ...validAuthEnv, BETTER_AUTH_URL: url });

    expect(load).toThrow('BETTER_AUTH_URL must be an http(s) origin URL');
    expect(load).not.toThrow('hunter2');
  });

  it('rejects an empty BREVO_API_KEY without quoting it', () => {
    const load = () => loadAuthEnv({ ...validAuthEnv, BREVO_API_KEY: '   ' });

    expect(load).toThrow('BREVO_API_KEY must not be empty');
  });

  it('rejects an invalid EMAIL_FROM without quoting it', () => {
    const bad = 'secret-email-not-valid';
    const load = () => loadAuthEnv({ ...validAuthEnv, EMAIL_FROM: bad });

    expect(load).toThrow('EMAIL_FROM must be a valid email address');
    expect(load).not.toThrow(bad);
  });

  it('keeps loadEnv scoped to DATABASE_URL only', () => {
    const dbUrl = 'postgres://user:pass@localhost:5433/fintrack';
    expect(loadEnv({ DATABASE_URL: dbUrl })).toEqual({ DATABASE_URL: dbUrl });
  });
});

describe('loadAiEnv', () => {
  const masterKey = 'a1'.repeat(32);

  it('reads a master key of 64 hex characters, in either case', () => {
    for (const value of [masterKey, masterKey.toUpperCase()]) {
      expect(loadAiEnv({ AI_MASTER_KEY: value }).masterKey).toEqual(
        Buffer.alloc(32, 0xa1),
      );
    }
  });

  it.each([
    ['is not set', undefined],
    ['is empty', ''],
    ['is one character short', masterKey.slice(1)],
    ['is one character long', `${masterKey}a`],
    ['is not hex', `g${masterKey.slice(1)}`],
    ['has a space around it', ` ${masterKey}`],
    ['is base64', Buffer.alloc(32, 1).toString('base64')],
  ])('gives no master key, without failing, when it %s', (_case, value) => {
    expect(loadAiEnv({ AI_MASTER_KEY: value })).toEqual({
      masterKey: null,
      allowedOrigins: [],
    });
  });

  it('reads the allowed origins, with http and IP hosts', () => {
    expect(
      loadAiEnv({
        AI_ALLOWED_ORIGINS:
          'http://127.0.0.1:11434, https://llm.example:8443,http://[::1]:1234',
      }).allowedOrigins,
    ).toEqual([
      'http://127.0.0.1:11434',
      'https://llm.example:8443',
      'http://[::1]:1234',
    ]);
    expect(loadAiEnv({ AI_ALLOWED_ORIGINS: '  ' }).allowedOrigins).toEqual([]);
  });

  it.each([
    'http://127.0.0.1:11434/v1',
    'http://127.0.0.1:11434/',
    'https://llm.example?a=1',
    'https://user:hunter2@llm.example',
    'https://LLM.example',
    'https://llm.example:443',
    'https://llm.example,',
    'ftp://llm.example',
    'llm.example',
  ])('refuses the origin list %s without quoting it', (value) => {
    const load = () =>
      loadAiEnv({ AI_MASTER_KEY: masterKey, AI_ALLOWED_ORIGINS: value });

    expect(load).toThrow(
      'AI_ALLOWED_ORIGINS must be a comma-separated list of http(s) origin URLs',
    );
    expect(load).not.toThrow(value);
    expect(load).not.toThrow('hunter2');
  });
});
