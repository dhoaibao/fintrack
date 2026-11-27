/**
 * Compatibility check for @thallesp/nestjs-better-auth on NestJS 12.
 * Uses an in-memory database independently from AppModule, which wires the
 * real Drizzle-backed AuthModule. See docs/references/better-auth-nestjs.md.
 */
import { randomBytes } from 'node:crypto';
import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Post,
  type INestApplication,
} from '@nestjs/common';
import {
  AllowAnonymous,
  AuthModule,
  OptionalAuth,
  OrgRoles,
  Roles,
  Session,
  UserHasPermission,
} from '@thallesp/nestjs-better-auth';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/bootstrap.js';
import { ErrorsModule } from '../src/common/errors/errors.module.js';

const auth = betterAuth({
  baseURL: 'http://localhost:3000',
  basePath: '/api/auth',
  secret: randomBytes(32).toString('base64'),
  database: memoryAdapter({
    user: [],
    session: [],
    account: [],
    verification: [],
  }),
  emailAndPassword: { enabled: true },
});

@Injectable()
class Greeter {
  greet() {
    return 'injected';
  }
}

@Controller('compat')
class CompatController {
  // No @Inject token: this resolves only if decorator metadata was emitted.
  constructor(private readonly greeter: Greeter) {}

  @Get('protected')
  protectedRoute(@Session() session: { user: { email: string } }) {
    return { email: session.user.email, di: this.greeter.greet() };
  }

  @Post('echo')
  @AllowAnonymous()
  echo(@Body() body: unknown) {
    return { body };
  }

  @Get('admin')
  @Roles(['admin'])
  admin() {
    return { reached: true };
  }

  @Get('optional')
  @OptionalAuth()
  optional(@Session() session: unknown) {
    return { signedIn: Boolean(session) };
  }

  @Get('optional-admin')
  @OptionalAuth()
  @Roles(['admin'])
  optionalAdmin() {
    return { reached: true };
  }

  @Get('optional-org-admin')
  @OptionalAuth()
  @OrgRoles(['admin'])
  optionalOrgAdmin() {
    return { reached: true };
  }

  @Get('optional-permission')
  @OptionalAuth()
  @UserHasPermission({ permission: { project: ['delete'] } })
  optionalPermission() {
    return { reached: true };
  }
}

@Controller('compat-unmarked')
class UnmarkedController {
  @Get()
  check() {
    return { status: 'ok' as const };
  }
}

@Module({
  imports: [ErrorsModule, AuthModule.forRoot({ auth })],
  controllers: [CompatController, UnmarkedController],
  providers: [Greeter],
})
class CompatModule {}

const credentials = {
  name: 'Compat User',
  email: 'compat@example.test',
  password: randomBytes(18).toString('base64'),
};

describe('Better Auth on NestJS 12', () => {
  let app: INestApplication;
  let anonymous: ReturnType<typeof request>;
  let signedIn: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    app = await createApp(CompatModule, { bodyParser: false, logger: false });
    await app.init();
    anonymous = request(app.getHttpServer());
    signedIn = request.agent(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
  });

  describe('routing', () => {
    it('serves the auth handler at /api/auth', async () => {
      const response = await anonymous.get('/api/auth/ok');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ok: true });
    });

    it('does not apply the global prefix to the auth base path twice', async () => {
      const response = await anonymous.get('/api/api/auth/ok');

      expect(response.status).toBe(404);
    });
  });

  describe('sessions', () => {
    it('rejects anonymous requests by default', async () => {
      const response = await anonymous.get('/api/compat/protected');

      expect(response.status).toBe(401);
    });

    it('signs up through the auth handler, which reads the raw body', async () => {
      const response = await signedIn
        .post('/api/auth/sign-up/email')
        .send(credentials);

      expect(response.status).toBe(200);
      expect(response.body.user.email).toBe(credentials.email);
      expect(response.headers['set-cookie']).toBeDefined();
    });

    it('accepts the session cookie and resolves injected providers', async () => {
      const response = await signedIn.get('/api/compat/protected');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        email: credentials.email,
        di: 'injected',
      });
    });

    // The global guard covers unmarked controllers by default; real public
    // routes like /api/health must opt out with @AllowAnonymous().
    it('routes unmarked controllers behind the global guard', async () => {
      expect((await anonymous.get('/api/compat-unmarked')).status).toBe(401);

      const response = await signedIn.get('/api/compat-unmarked');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'ok' });
    });
  });

  describe('body parsing with bodyParser: false', () => {
    it('parses JSON on routes outside the auth base path', async () => {
      const response = await anonymous
        .post('/api/compat/echo')
        .send({ note: 'cà phê', amount: '35000' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        body: { note: 'cà phê', amount: '35000' },
      });
    });
  });

  describe('authorization decorators', () => {
    it('reports the session state on an @OptionalAuth() route', async () => {
      expect((await anonymous.get('/api/compat/optional')).body).toEqual({
        signedIn: false,
      });
      expect((await signedIn.get('/api/compat/optional')).body).toEqual({
        signedIn: true,
      });
    });

    it('enforces a role without @OptionalAuth()', async () => {
      expect((await anonymous.get('/api/compat/admin')).status).toBe(401);
      expect((await signedIn.get('/api/compat/admin')).status).toBe(403);
    });

    // Upstream bug #182, asserted as observed behavior: never combine
    // @OptionalAuth() with role, organization, or permission decorators.
    // If this fails after an upgrade, the bug may be fixed; revisit the rule.
    it.each(['optional-admin', 'optional-org-admin', 'optional-permission'])(
      'known bug #182: anonymous requests bypass the check on %s',
      async (route) => {
        const response = await anonymous.get(`/api/compat/${route}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ reached: true });
        expect((await signedIn.get(`/api/compat/${route}`)).status).toBe(403);
      },
    );
  });
});
