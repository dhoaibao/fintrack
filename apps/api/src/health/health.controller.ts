import { Controller, Get } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';

@Controller('health')
@AllowAnonymous()
export class HealthController {
  // Liveness only; a database probe belongs with the data layer.
  @Get()
  check() {
    return { status: 'ok' as const };
  }
}
