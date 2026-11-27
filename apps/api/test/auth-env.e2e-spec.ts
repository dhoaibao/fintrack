import { describe, expect, it } from 'vitest';
import { loadAuthEnv, loadEnv } from '../src/config/env.js';

const validAuthEnv = {
  BETTER_AUTH_SECRET: 'secret-value-that-is-over-32-characters',
  BETTER_AUTH_URL: 'http://localhost:3000',
  BREVO_API_KEY: 'xkeysib-secret-value',
  EMAIL_FROM: 'noreply@fintrack.vn',
};

describe('loadAuthEnv', () => {
  it('accepts valid auth and email environment variables', () => {
    expect(loadAuthEnv(validAuthEnv)).toEqual(validAuthEnv);
  });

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
