import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface HealthResponse {
  status: 'ok';
  database: 'up';
}

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<HealthResponse> {
    if (!(await this.isDatabaseUp())) {
      throw new ServiceUnavailableException('Database unavailable');
    }

    return { status: 'ok', database: 'up' };
  }

  private async isDatabaseUp(): Promise<boolean> {
    try {
      return await this.prisma.ping();
    } catch {
      return false;
    }
  }
}
