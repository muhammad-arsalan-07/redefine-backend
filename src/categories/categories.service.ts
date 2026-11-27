import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { prismaUniqueFields } from '../common/utils/prisma-error.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CategoryUsageService } from './category-usage.service.js';
import {
  buildCategoryNameKey,
  generateCategorySlug,
  normalizeCategoryName,
} from './category-fields.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

export interface CategoryResponse {
  id: string;
  name: string;
  slug: string;
  programCount: number;
  createdAt: Date;
  updatedAt: Date;
}

function hasPrismaCode(error: unknown, code: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === code
  );
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categoryUsageService: CategoryUsageService,
  ) {}

  async findAll(): Promise<CategoryResponse[]> {
    const categories = await this.prisma.category.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    return Promise.all(
      categories.map(async (category) => ({
        id: String(category.id),
        name: category.name,
        slug: category.slug,
        programCount: await this.categoryUsageService.countProgramsUsing(category),
        createdAt: category.createdAt,
        updatedAt: category.updatedAt,
      })),
    );
  }

  async create(dto: CreateCategoryDto): Promise<CategoryResponse> {
    const name = normalizeCategoryName(dto.name);
    const nameKey = buildCategoryNameKey(name);

    await this.assertNameAvailable(nameKey);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const category = await this.prisma.category.create({
          data: {
            name,
            nameKey,
            slug: generateCategorySlug(name),
          },
        });

        return {
          id: String(category.id),
          name: category.name,
          slug: category.slug,
          programCount: 0,
          createdAt: category.createdAt,
          updatedAt: category.updatedAt,
        };
      } catch (error) {
        const fields = prismaUniqueFields(error);
        if (fields.some((field) => field.toLowerCase().includes('name'))) {
          throw this.duplicateNameException();
        }
        if (fields.some((field) => field.toLowerCase().includes('slug'))) {
          continue;
        }
        throw error;
      }
    }

    throw new ConflictException({
      message: 'Unable to generate a unique category slug. Please try again.',
      error: 'Conflict',
    });
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryResponse> {
    const categoryId = this.parseId(id);
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      throw this.notFoundException();
    }

    const name = normalizeCategoryName(dto.name);
    const nameKey = buildCategoryNameKey(name);

    if (nameKey !== category.nameKey) {
      await this.assertNameAvailable(nameKey, categoryId);
    }

    let saved;
    try {
      saved = await this.prisma.category.update({
        where: { id: categoryId },
        data: { name, nameKey },
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002')) {
        throw this.duplicateNameException();
      }
      throw error;
    }

    return {
      id: String(saved.id),
      name: saved.name,
      slug: saved.slug,
      programCount: await this.categoryUsageService.countProgramsUsing(saved),
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
    };
  }

  async remove(id: string): Promise<{ id: string; deleted: true }> {
    const categoryId = this.parseId(id);
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      throw this.notFoundException();
    }

    const programCount = await this.categoryUsageService.countProgramsUsing(category);
    if (programCount > 0) {
      throw this.inUseException(programCount);
    }

    try {
      await this.prisma.category.delete({ where: { id: categoryId } });
    } catch (error) {
      // A concurrent insert can still race the usage check; map the FK
      // violation to the original 409 envelope.
      if (hasPrismaCode(error, 'P2003')) {
        const sqlCount = await this.prisma.program.count({
          where: { categoryId },
        });
        throw this.inUseException(Math.max(sqlCount, 1));
      }
      throw error;
    }

    return { id, deleted: true };
  }

  private parseId(value: string): number {
    const id = Number(value);
    if (
      typeof value !== 'string' ||
      !/^\d+$/.test(value) ||
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      throw this.notFoundException();
    }
    return id;
  }

  private async assertNameAvailable(
    nameKey: string,
    excludeId?: number,
  ): Promise<void> {
    const existing = await this.prisma.category.findUnique({
      where: { nameKey },
      select: { id: true },
    });

    if (existing && existing.id !== excludeId) {
      throw this.duplicateNameException();
    }
  }

  private notFoundException(): NotFoundException {
    return new NotFoundException({
      message: 'Category not found',
      error: 'Not Found',
    });
  }

  private duplicateNameException(): ConflictException {
    return new ConflictException({
      message: 'A category with this name already exists.',
      error: 'Conflict',
      details: [
        {
          field: 'name',
          messages: ['A category with this name already exists'],
        },
      ],
    });
  }

  private inUseException(programCount: number): ConflictException {
    return new ConflictException({
      message: `Category is used by ${programCount} program${programCount === 1 ? '' : 's'} and cannot be deleted.`,
      error: 'Conflict',
      details: [{ field: 'category', messages: ['Category is in use'] }],
      programCount,
    });
  }
}
