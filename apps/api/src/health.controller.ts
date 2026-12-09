import { Controller, Get, Inject } from '@nestjs/common';

import { PrismaService } from './prisma.service';

@Controller()
export class HealthController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get('health')
  health(): { status: string; service: string } {
    return { status: 'ok', service: 'api' };
  }

  @Get('health/ready')
  async ready(): Promise<{ status: string }> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ready' };
  }
}
