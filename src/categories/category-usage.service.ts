import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/** Counts live SQL programs that reference a category. */
@Injectable()
export class CategoryUsageService {
  constructor(private readonly prisma: PrismaService) {}

  async countProgramsUsing(category: { id: number | string }): Promise<number> {
    const id = Number(category.id);
    if (!Number.isSafeInteger(id) || id <= 0) return 0;
    return this.prisma.program.count({ where: { categoryId: id } });
  }
}
