import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/** Validates and resolves SQL-backed category/location references for programs. */
@Injectable()
export class ProgramReferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCategoryExists(categoryId: string): Promise<number> {
    const id = this.parseId(categoryId, 'categoryId');
    const exists = await this.prisma.category.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) {
      throw this.unknownId('categoryId', 'Category not found');
    }
    return id;
  }

  async assertLocationExists(locationId: string): Promise<number> {
    const id = this.parseId(locationId, 'locationId');
    const exists = await this.prisma.location.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) {
      throw this.unknownId('locationId', 'Location not found');
    }
    return id;
  }

  async resolveCategoryBySlug(slug: string): Promise<number | null> {
    const category = await this.prisma.category.findUnique({
      where: { slug },
      select: { id: true },
    });
    return category?.id ?? null;
  }

  async resolveLocationBySlug(slug: string): Promise<number | null> {
    const location = await this.prisma.location.findUnique({
      where: { slug },
      select: { id: true },
    });
    return location?.id ?? null;
  }

  async findAllCategories(): Promise<Array<{ id: string; name: string }>> {
    const rows = await this.prisma.category.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true },
    });
    return rows.map((row) => ({ id: String(row.id), name: row.name }));
  }

  async findAllLocations(): Promise<Array<{ id: string; name: string }>> {
    const rows = await this.prisma.location.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true },
    });
    return rows.map((row) => ({ id: String(row.id), name: row.name }));
  }

  private parseId(id: string, field: string): number {
    if (typeof id !== 'string' || !/^\d+$/.test(id)) {
      throw this.unknownId(field, `${field} must be a positive integer`);
    }

    const parsed = Number(id);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw this.unknownId(field, `${field} must be a positive integer`);
    }
    return parsed;
  }

  private unknownId(field: string, message: string): UnprocessableEntityException {
    return new UnprocessableEntityException({
      message: 'Validation failed',
      error: 'Unprocessable Entity',
      details: [{ field, messages: [message] }],
    });
  }
}
