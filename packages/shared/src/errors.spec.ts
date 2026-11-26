import { describe, expect, it } from 'vitest';
import { apiErrorSchema } from './errors.js';

describe('apiErrorSchema', () => {
  it('accepts a code with a message', () => {
    const body = { code: 'NOT_FOUND', message: 'Cannot GET /api/nope' };

    expect(apiErrorSchema.parse(body)).toEqual(body);
  });

  it('accepts details with a path', () => {
    const body = {
      code: 'VALIDATION_FAILED',
      message: 'Request validation failed',
      details: [{ path: ['items', 0, 'name'], message: 'Required' }],
    };

    expect(apiErrorSchema.parse(body)).toEqual(body);
  });

  it.each([
    { code: 'SOMETHING_ELSE', message: 'x' },
    { code: 'NOT_FOUND' },
    { message: 'x' },
    { statusCode: 404, message: 'Not Found', error: 'Not Found' },
  ])('rejects %o', (body) => {
    expect(apiErrorSchema.safeParse(body).success).toBe(false);
  });
});
