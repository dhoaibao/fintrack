import { apiErrorSchema } from '@fintrack/shared';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpException,
  Logger,
  Module,
  Param,
  Post,
  ServiceUnavailableException,
  type INestApplication,
} from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { z } from 'zod';
import { AppModule } from '../src/app.module.js';
import { createApp } from '../src/bootstrap.js';
import { AppError } from '../src/common/errors/app-error.js';

const SECRET = 'Cà phê 35000';

const itemSchema = z.object({
  name: z.string(),
  tags: z.array(z.string()).optional(),
});

@Controller('probe')
@AllowAnonymous()
class ProbeController {
  @Post('items')
  create(@Body({ schema: itemSchema }) body: z.output<typeof itemSchema>) {
    return body;
  }

  @Post('strict')
  strict(
    @Body({ schema: z.strictObject({ name: z.string() }) }) body: unknown,
  ) {
    return body;
  }

  @Get('items/:id')
  find(@Param('id') id: string) {
    return { id };
  }

  @Get('crash')
  crash(): never {
    throw new Error(`Failed query\nparams: ${SECRET}\n    at ${SECRET}`, {
      cause: new TypeError(SECRET),
    });
  }

  @Get('thrown-string')
  thrownString(): never {
    throw SECRET;
  }

  @Get('app-error')
  appError(): never {
    throw new AppError('CONFLICT', 409, 'Already exists');
  }

  @Get('app-error-500')
  appServerError(): never {
    throw new AppError('CONFLICT', 500, SECRET);
  }

  @Get('conflict')
  conflict(): never {
    throw new ConflictException(SECRET);
  }

  @Get('bad-request')
  badRequest(): never {
    throw new BadRequestException('Not allowed here');
  }

  @Get('status/401')
  unauthorized(): never {
    throw new HttpException('no session', 401);
  }

  @Get('status/403')
  forbidden(): never {
    throw new HttpException('not a member', 403);
  }

  @Get('status/418')
  teapot(): never {
    throw new HttpException('teapot', 418);
  }

  @Get('status/429')
  limited(): never {
    throw new HttpException('slow down', 429);
  }

  @Get('unavailable')
  unavailable(): never {
    throw new ServiceUnavailableException(SECRET);
  }
}

@Module({ imports: [AppModule], controllers: [ProbeController] })
class ProbeModule {}

describe('API error format', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp(ProbeModule, { logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const api = () => request(app.getHttpServer());

  async function expectError(test: request.Test, status: number, code: string) {
    const response = await test;

    expect(response.status).toBe(status);
    const body = apiErrorSchema.strict().parse(response.body);
    expect(body.code).toBe(code);
    return body;
  }

  it('answers an unknown route with NOT_FOUND', async () => {
    await expectError(api().get('/api/nope'), 404, 'NOT_FOUND');
  });

  it('passes a valid body through the schema', async () => {
    const response = await api()
      .post('/api/probe/items')
      .send({ name: 'Cà phê', extra: true });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ name: 'Cà phê' });
  });

  it('reports the path of each schema issue', async () => {
    const body = await expectError(
      api()
        .post('/api/probe/items')
        .send({ tags: ['a', 2] }),
      400,
      'VALIDATION_FAILED',
    );

    expect(body.details?.map((detail) => detail.path)).toEqual([
      ['name'],
      ['tags', 1],
    ]);
  });

  it('answers malformed JSON without echoing the body', async () => {
    const body = await expectError(
      api()
        .post('/api/probe/items')
        .set('Content-Type', 'application/json')
        .send(`{"name": ${SECRET}`),
      400,
      'VALIDATION_FAILED',
    );

    expect(JSON.stringify(body)).not.toContain('35000');
  });

  it.each<[string, () => request.Test, number, string]>([
    [
      'the query of an unknown route',
      () => api().get('/api/nope?token=s3cretvalue'),
      404,
      'NOT_FOUND',
    ],
    [
      'a malformed path parameter',
      () => api().get('/api/probe/items/s3cretvalue%E0%A4%A'),
      400,
      'BAD_REQUEST',
    ],
    [
      'an unsupported charset',
      () =>
        api()
          .post('/api/probe/items')
          .set('Content-Type', 'application/json; charset=s3cretvalue')
          .send('{}'),
      415,
      'BAD_REQUEST',
    ],
    [
      'an unrecognized key',
      () => api().post('/api/probe/strict').send({ name: 'a', s3cretvalue: 1 }),
      400,
      'VALIDATION_FAILED',
    ],
  ])('does not echo %s', async (_case, send, status, code) => {
    const body = await expectError(send(), status, code);

    expect(JSON.stringify(body).toLowerCase()).not.toContain('s3cretvalue');
  });

  it('keeps the message of an AppError and replaces other messages', async () => {
    const tailored = await expectError(
      api().get('/api/probe/app-error'),
      409,
      'CONFLICT',
    );
    const framework = await expectError(
      api().get('/api/probe/conflict'),
      409,
      'CONFLICT',
    );

    expect(tailored.message).toBe('Already exists');
    expect(framework.message).toBe('Conflict');
  });

  it.each([
    ['app-error', 409, 'CONFLICT'],
    ['conflict', 409, 'CONFLICT'],
    ['bad-request', 400, 'BAD_REQUEST'],
    ['status/401', 401, 'UNAUTHORIZED'],
    ['status/403', 403, 'FORBIDDEN'],
    ['status/418', 418, 'BAD_REQUEST'],
    ['status/429', 429, 'RATE_LIMITED'],
  ])('maps %s to %i %s', async (route, status, code) => {
    await expectError(api().get(`/api/probe/${route}`), status, code);
  });

  it.each([
    ['crash', 500],
    ['thrown-string', 500],
    ['app-error-500', 500],
    ['unavailable', 503],
  ])('hides the details of %s from clients and logs', async (route, status) => {
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});

    const body = await expectError(
      api().get(`/api/probe/${route}`),
      status,
      'INTERNAL_ERROR',
    );

    expect(body).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0]?.[0])).not.toContain('35000');
  });

  it('logs the error names and stack frames', async () => {
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});

    await api().get('/api/probe/crash');

    const logged = String(log.mock.calls[0]?.[0]);
    expect(logged).toMatch(/^Error\n\s+at /);
    expect(logged).toContain('Caused by: TypeError');
  });
});
