import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  // Liveness only; a database probe belongs with the data layer.
  @Get()
  check() {
    return { status: 'ok' as const };
  }
}
