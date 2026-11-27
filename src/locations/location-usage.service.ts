import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/** Counts live SQL programs that reference a location. */
@Injectable()
export class LocationUsageService {
  constructor(private readonly prisma: PrismaService) {}

  async countProgramsUsing(location: { id: number | string }): Promise<number> {
    const id = Number(location.id);
    if (!Number.isSafeInteger(id) || id <= 0) return 0;
    return this.prisma.program.count({ where: { locationId: id } });
  }
}
