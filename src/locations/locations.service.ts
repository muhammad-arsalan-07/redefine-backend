import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { prismaUniqueFields } from '../common/utils/prisma-error.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LocationUsageService } from './location-usage.service.js';
import {
  buildLocationNameKey,
  generateLocationSlug,
  normalizeLocationName,
} from './location-fields.js';
import { CreateLocationDto } from './dto/create-location.dto.js';
import { UpdateLocationDto } from './dto/update-location.dto.js';

export interface LocationResponse {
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
export class LocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly locationUsageService: LocationUsageService,
  ) {}

  async findAll(): Promise<LocationResponse[]> {
    const locations = await this.prisma.location.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    return Promise.all(
      locations.map(async (location) => ({
        id: String(location.id),
        name: location.name,
        slug: location.slug,
        programCount: await this.locationUsageService.countProgramsUsing(location),
        createdAt: location.createdAt,
        updatedAt: location.updatedAt,
      })),
    );
  }

  async create(dto: CreateLocationDto): Promise<LocationResponse> {
    const name = normalizeLocationName(dto.name);
    const nameKey = buildLocationNameKey(name);

    await this.assertNameAvailable(nameKey);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const location = await this.prisma.location.create({
          data: {
            name,
            nameKey,
            slug: generateLocationSlug(name),
          },
        });

        return {
          id: String(location.id),
          name: location.name,
          slug: location.slug,
          programCount: 0,
          createdAt: location.createdAt,
          updatedAt: location.updatedAt,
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
      message: 'Unable to generate a unique location slug. Please try again.',
      error: 'Conflict',
    });
  }

  async update(id: string, dto: UpdateLocationDto): Promise<LocationResponse> {
    const locationId = this.parseId(id);
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
    });
    if (!location) {
      throw this.notFoundException();
    }

    const name = normalizeLocationName(dto.name);
    const nameKey = buildLocationNameKey(name);

    if (nameKey !== location.nameKey) {
      await this.assertNameAvailable(nameKey, locationId);
    }

    let saved;
    try {
      saved = await this.prisma.location.update({
        where: { id: locationId },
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
      programCount: await this.locationUsageService.countProgramsUsing(saved),
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
    };
  }

  async remove(id: string): Promise<{ id: string; deleted: true }> {
    const locationId = this.parseId(id);
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
    });
    if (!location) {
      throw this.notFoundException();
    }

    const programCount = await this.locationUsageService.countProgramsUsing(location);
    if (programCount > 0) {
      throw this.inUseException(programCount);
    }

    try {
      await this.prisma.location.delete({ where: { id: locationId } });
    } catch (error) {
      // A concurrent insert can still race the usage check; map the FK
      // violation to the original 409 envelope.
      if (hasPrismaCode(error, 'P2003')) {
        const sqlCount = await this.prisma.program.count({
          where: { locationId },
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
    const existing = await this.prisma.location.findUnique({
      where: { nameKey },
      select: { id: true },
    });

    if (existing && existing.id !== excludeId) {
      throw this.duplicateNameException();
    }
  }

  private notFoundException(): NotFoundException {
    return new NotFoundException({
      message: 'Location not found',
      error: 'Not Found',
    });
  }

  private duplicateNameException(): ConflictException {
    return new ConflictException({
      message: 'A location with this name already exists.',
      error: 'Conflict',
      details: [
        {
          field: 'name',
          messages: ['A location with this name already exists'],
        },
      ],
    });
  }

  private inUseException(programCount: number): ConflictException {
    return new ConflictException({
      message: `Location is used by ${programCount} program${programCount === 1 ? '' : 's'} and cannot be deleted.`,
      error: 'Conflict',
      details: [{ field: 'location', messages: ['Location is in use'] }],
      programCount,
    });
  }
}
