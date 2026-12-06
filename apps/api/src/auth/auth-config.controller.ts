import { Controller, Get, Header } from '@nestjs/common';
import { AllowAnonymous, AuthService } from '@thallesp/nestjs-better-auth';

@Controller('auth-config')
export class AuthConfigController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  @AllowAnonymous()
  @Header('Cache-Control', 'no-store')
  get() {
    return {
      google: Boolean(this.auth.instance.options.socialProviders?.google),
    };
  }
}
