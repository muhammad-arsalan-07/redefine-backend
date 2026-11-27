import { ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { HealthController } from './health.controller.js';

function createController(ping: () => Promise<boolean>): HealthController {
  // M1 contract: the response shape stays unchanged; only the SQL ping is used.
  const prisma = { ping } as unknown as PrismaService;
  return new HealthController(prisma);
}

describe('HealthController', () => {
  it('reports the database as up when the SQL ping succeeds', async () => {
    const controller = createController(async () => true);

    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('returns 503 when the SQL ping fails', async () => {
    const controller = createController(async () => false);

    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('returns 503 when the SQL ping throws', async () => {
    const controller = createController(async () => {
      throw new Error('connection lost');
    });

    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
