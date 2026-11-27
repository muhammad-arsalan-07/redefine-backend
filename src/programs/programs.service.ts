import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  Prisma,
  Program as SqlProgram,
  ProgramSource as SqlProgramSource,
  ProgramStatus as SqlProgramStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { escapeLikePattern } from '../common/utils/escape-like-pattern.js';
import { buildPaginationMeta } from '../common/utils/pagination.js';
import {
  deriveShortDescription,
  generateProgramSlug,
  isProgramStartDate,
  parseProgramDate,
} from './program-fields.js';
import { CreateAdminProgramDto } from './dto/create-admin-program.dto.js';
import { CreateProgramDto } from './dto/create-program.dto.js';
import { ListAdminProgramsQueryDto } from './dto/list-admin-programs-query.dto.js';
import { ListProgramsQueryDto } from './dto/list-programs.dto.js';
import { ListPublicProgramsQueryDto } from './dto/list-public-programs-query.dto.js';
import { PublishProgramDto } from './dto/publish-program.dto.js';
import { ReviewProgramDto } from './dto/review-program.dto.js';
import { UpdateAdminProgramDto } from './dto/update-admin-program.dto.js';
import { UpdateProgramDto } from './dto/update-program.dto.js';
import {
  APPROVED_PROGRAM_DELETE_MESSAGE,
  PROGRAM_CURRENCY,
  PROGRAM_PUBLISH_STATUS_MESSAGE,
  ProgramSource,
  ProgramStatus,
  PUBLIC_PROGRAMS_MAX_ITEMS,
} from './programs.constants.js';
import { ProgramReferencesService } from './program-references.service.js';
import {
  PROGRAM_IMAGE_STORAGE,
  type ProgramImageStorage,
  type StoredProgramImage,
} from './image-storage/program-image-storage.js';
import { processProgramImage } from './image-processing/program-image.processor.js';

export interface ProgramRef {
  id: string;
  name: string;
}

export interface PublicProgramRef extends ProgramRef {
  slug: string;
}

export interface ProgramDetail {
  id: string;
  title: string;
  slug: string;
  category: ProgramRef;
  description: string;
  shortDescription: string;
  startDate: Date;
  startTime: string;
  location: ProgramRef;
  totalSeats: number;
  totalDays: number;
  price: number;
  currency: string;
  source: string;
  institute: string | undefined;
  status: string;
  isPublished: boolean;
  reviewNote: string | undefined;
  reviewedAt: Date | undefined;
  reviewedBy: string | undefined;
  imageUrl: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AdminProgramDetail extends Omit<ProgramDetail, 'institute'> {
  institute: string | null;
  instituteCompanyName?: string;
}

/** The complete public response shape; all fields are explicitly whitelisted. */
export interface PublicProgramDetail {
  id: string;
  slug: string;
  title: string;
  category: PublicProgramRef;
  description: string;
  shortDescription: string;
  startDate: Date;
  startTime: string;
  location: PublicProgramRef;
  totalSeats: number;
  totalDays: number;
  price: number;
  currency: string;
  source: string;
  imageUrl: string | null;
}

interface RefRow {
  id: number;
  name: string;
  slug: string;
}

/**
 * Every program read/write that returns a record selects only program columns.
 * The image relation (and its binary `program_images.data` column) is never
 * included in normal list, detail, admin or institute queries.
 */
const PROGRAM_SCALAR_SELECT = {
  id: true,
  title: true,
  slug: true,
  categoryId: true,
  description: true,
  shortDescription: true,
  startDate: true,
  startTime: true,
  locationId: true,
  totalSeats: true,
  totalDays: true,
  price: true,
  currency: true,
  source: true,
  instituteId: true,
  status: true,
  isPublished: true,
  reviewNote: true,
  reviewedAt: true,
  reviewedById: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.ProgramSelect;

type PublicProgramRecord = Pick<
  SqlProgram,
  | 'id'
  | 'slug'
  | 'title'
  | 'description'
  | 'shortDescription'
  | 'startDate'
  | 'startTime'
  | 'totalSeats'
  | 'totalDays'
  | 'price'
  | 'currency'
  | 'source'
> & { category: RefRow; location: RefRow };

interface ProgramContentInput {
  title?: string;
  categoryId?: string;
  description?: string;
  startDate?: string;
  startTime?: string;
  locationId?: string;
  totalSeats?: number;
  totalDays?: number;
  price?: number;
}

function invalidStartDate(): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: 'Validation failed',
    error: 'Unprocessable Entity',
    details: [
      {
        field: 'startDate',
        messages: [
          'startDate must be a valid YYYY-MM-DD date not earlier than today',
        ],
      },
    ],
  });
}

function invalidFilter(field: string, _value: string): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: 'Validation failed',
    error: 'Unprocessable Entity',
    details: [
      { field, messages: [`${field} must be a positive integer`] },
    ],
  });
}

@Injectable()
export class ProgramsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly programReferencesService: ProgramReferencesService,
    @Inject(PROGRAM_IMAGE_STORAGE)
    private readonly programImageStorage: ProgramImageStorage,
  ) {}

  async create(
    dto: CreateProgramDto,
    instituteId: string,
  ): Promise<ProgramDetail> {
    const [categoryId, locationId] = await Promise.all([
      this.programReferencesService.assertCategoryExists(dto.categoryId),
      this.programReferencesService.assertLocationExists(dto.locationId),
    ]);

    const program = await this.prisma.program.create({
      data: {
        title: dto.title,
        slug: generateProgramSlug(dto.title),
        categoryId,
        description: dto.description,
        shortDescription: deriveShortDescription(dto.description),
        startDate: this.toStartDate(dto.startDate),
        startTime: dto.startTime,
        locationId,
        totalSeats: dto.totalSeats,
        totalDays: dto.totalDays,
        price: dto.price,
        currency: PROGRAM_CURRENCY,
        source: this.sqlSource(ProgramSource.Institute),
        instituteId: this.requiredSqlId(instituteId),
        status: this.sqlStatus(ProgramStatus.Pending),
        isPublished: false,
      },
      select: PROGRAM_SCALAR_SELECT,
    });

    return this.toDetailWithRefs(program);
  }

  async findAll(
    query: ListProgramsQueryDto,
    instituteId: string,
  ): Promise<{
    data: ProgramDetail[];
    meta: ReturnType<typeof buildPaginationMeta>;
  }> {
    const ownerId = this.requiredSqlId(instituteId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const sortBy = query.sortBy ?? 'createdAt';
    const order = query.order === 'asc' ? 'asc' : 'desc';
    const where: Prisma.ProgramWhereInput = {
      instituteId: ownerId,
      ...this.contentFilters(query),
    };

    const [records, total] = await Promise.all([
      this.prisma.program.findMany({
        where,
        orderBy: { [sortBy]: order },
        skip: (page - 1) * limit,
        take: limit,
        select: PROGRAM_SCALAR_SELECT,
      }),
      this.prisma.program.count({ where }),
    ]);

    const imageMetas = await this.programImageStorage.getMetas(
      records.map((record) => String(record.id)),
    );

    return {
      data: records.map((record) =>
        this.toDetail(
          record,
          imageMetas.get(String(record.id))?.sha256
            ? this.buildInstituteImageUrl(
                String(record.id),
                imageMetas.get(String(record.id))!.sha256,
              )
            : null,
        ),
      ),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async findOne(id: string, instituteId: string): Promise<ProgramDetail> {
    const program = await this.findOwned(id, instituteId);
    return this.toDetailWithRefs(program);
  }

  async update(
    id: string,
    dto: UpdateProgramDto,
    instituteId: string,
  ): Promise<ProgramDetail> {
    this.assertHasUpdates(dto);
    const program = await this.findOwned(id, instituteId);
    const content = await this.buildContentData(dto);
    const resetsApproval = this.shouldResetApproval(program.status);

    // Content changes and the approval reset commit together.
    const saved = await this.prisma.$transaction(async (tx) =>
      tx.program.update({
        where: { id: program.id },
        data: {
          ...content,
          ...(resetsApproval
            ? { status: this.sqlStatus(ProgramStatus.Pending), isPublished: false }
            : {}),
        },
        select: PROGRAM_SCALAR_SELECT,
      }),
    );

    return this.toDetailWithRefs(saved);
  }

  async remove(
    id: string,
    instituteId: string,
  ): Promise<{ id: string; deleted: true }> {
    const program = await this.findOwned(id, instituteId);
    if (program.status === this.sqlStatus(ProgramStatus.Approved)) {
      throw new ConflictException(APPROVED_PROGRAM_DELETE_MESSAGE);
    }
    await this.prisma.program.delete({ where: { id: program.id } });
    await this.programImageStorage.remove(id);
    return { id, deleted: true };
  }

  async adminCreate(dto: CreateAdminProgramDto): Promise<AdminProgramDetail> {
    const [categoryId, locationId] = await Promise.all([
      this.programReferencesService.assertCategoryExists(dto.categoryId),
      this.programReferencesService.assertLocationExists(dto.locationId),
    ]);

    const program = await this.prisma.program.create({
      data: {
        title: dto.title,
        slug: generateProgramSlug(dto.title),
        categoryId,
        description: dto.description,
        shortDescription: deriveShortDescription(dto.description),
        startDate: this.toAnyStartDate(dto.startDate),
        startTime: dto.startTime,
        locationId,
        totalSeats: dto.totalSeats,
        totalDays: dto.totalDays,
        price: dto.price,
        currency: PROGRAM_CURRENCY,
        source: this.sqlSource(ProgramSource.Admin),
        status: this.sqlStatus(ProgramStatus.Approved),
        isPublished: dto.isPublished ?? true,
      },
      select: PROGRAM_SCALAR_SELECT,
    });

    return this.toAdminDetailWithRefs(program);
  }

  async adminFindAll(query: ListAdminProgramsQueryDto): Promise<{
    data: AdminProgramDetail[];
    meta: ReturnType<typeof buildPaginationMeta>;
  }> {
    const where: Prisma.ProgramWhereInput = this.contentFilters(query);
    if (query.source) {
      where.source = this.sqlSource(query.source as ProgramSource);
    }
    if (query.institute) {
      where.instituteId = this.filterId(query.institute, 'institute');
    }
    if (query.category) {
      where.categoryId = this.filterId(query.category, 'category');
    }
    if (query.location) {
      where.locationId = this.filterId(query.location, 'location');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const sortBy = query.sortBy ?? 'createdAt';
    const order = query.order === 'asc' ? 'asc' : 'desc';

    const [records, total] = await Promise.all([
      this.prisma.program.findMany({
        where,
        orderBy: { [sortBy]: order },
        skip: (page - 1) * limit,
        take: limit,
        select: PROGRAM_SCALAR_SELECT,
      }),
      this.prisma.program.count({ where }),
    ]);

    const [companyNames, imageMetas] = await Promise.all([
      this.findInstituteCompanyNames(
        records
          .filter(
            (record) =>
              record.source === this.sqlSource(ProgramSource.Institute) &&
              record.instituteId !== null,
          )
          .map((record) => record.instituteId!)
      ),
      this.programImageStorage.getMetas(
        records.map((record) => String(record.id)),
      ),
    ]);

    return {
      data: records.map((record) => {
        const meta = imageMetas.get(String(record.id));
        return this.toAdminDetail(
          record,
          meta ? this.buildAdminImageUrl(String(record.id), meta.sha256) : null,
          record.instituteId === null
            ? undefined
            : companyNames.get(String(record.instituteId)),
        );
      }),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async adminFindById(id: string): Promise<AdminProgramDetail> {
    const program = await this.findProgram(id);
    return this.toAdminDetailWithRefs(program, await this.companyNameFor(program));
  }

  async adminUpdate(
    id: string,
    dto: UpdateAdminProgramDto,
  ): Promise<AdminProgramDetail> {
    this.assertHasUpdates(dto);
    const program = await this.findProgram(id);
    const content = await this.buildContentData(dto);
    // Admin edits deliberately leave status, publication and ownership alone.
    const saved = await this.prisma.program.update({
      where: { id: program.id },
      data: content,
      select: PROGRAM_SCALAR_SELECT,
    });
    return this.toAdminDetailWithRefs(saved, await this.companyNameFor(saved));
  }

  async adminReview(
    id: string,
    dto: ReviewProgramDto,
    adminId: string,
  ): Promise<AdminProgramDetail> {
    const program = await this.findProgram(id);

    if (program.source !== this.sqlSource(ProgramSource.Institute)) {
      throw this.onlyInstituteProgramsException();
    }

    const saved = await this.prisma.program.update({
      where: { id: program.id },
      data: {
        status: this.sqlStatus(dto.status as ProgramStatus),
        ...(dto.reviewNote !== undefined ? { reviewNote: dto.reviewNote } : {}),
        reviewedAt: new Date(),
        reviewedById: this.requiredSqlId(adminId),
        isPublished:
          dto.status === ProgramStatus.Approved ? (dto.isPublished ?? true) : false,
      },
      select: PROGRAM_SCALAR_SELECT,
    });
    return this.toAdminDetailWithRefs(saved, await this.companyNameFor(saved));
  }

  async adminPublish(
    id: string,
    dto: PublishProgramDto,
  ): Promise<AdminProgramDetail> {
    const program = await this.findProgram(id);
    if (program.status !== this.sqlStatus(ProgramStatus.Approved)) {
      throw new ConflictException(PROGRAM_PUBLISH_STATUS_MESSAGE);
    }

    const saved = await this.prisma.program.update({
      where: { id: program.id },
      data: { isPublished: dto.isPublished },
      select: PROGRAM_SCALAR_SELECT,
    });
    return this.toAdminDetailWithRefs(saved, await this.companyNameFor(saved));
  }

  async adminRemove(id: string): Promise<{ id: string; deleted: true }> {
    const program = await this.findProgram(id);
    await this.prisma.program.delete({ where: { id: program.id } });
    await this.programImageStorage.remove(id);
    return { id, deleted: true };
  }

  async getProgramImageForAdmin(id: string): Promise<StoredProgramImage> {
    await this.findProgram(id);
    const image = await this.programImageStorage.get(id);
    if (!image) throw new NotFoundException('Program image not found');
    return image;
  }

  async getProgramImageForInstitute(
    id: string,
    instituteId: string,
  ): Promise<StoredProgramImage> {
    await this.findOwned(id, instituteId);
    const image = await this.programImageStorage.get(id);
    if (!image) throw new NotFoundException('Program image not found');
    return image;
  }

  async getPublicProgramImageBySlug(slug: string): Promise<StoredProgramImage> {
    const program = await this.findVisibleBySlug(slug);
    const image = await this.programImageStorage.get(String(program.id));
    if (!image) throw new NotFoundException('Program not found');
    return image;
  }

  async upsertProgramImageForInstitute(
    id: string,
    instituteId: string,
    fileBuffer: Buffer,
  ): Promise<ProgramDetail> {
    const program = await this.findOwned(id, instituteId);
    const processed = await processProgramImage(fileBuffer);
    await this.programImageStorage.save(id, processed);

    return this.toDetailWithRefs(
      await this.resetApprovalAfterImageChange(program),
    );
  }

  async removeProgramImageForInstitute(
    id: string,
    instituteId: string,
  ): Promise<ProgramDetail> {
    const program = await this.findOwned(id, instituteId);
    await this.programImageStorage.remove(id);

    return this.toDetailWithRefs(
      await this.resetApprovalAfterImageChange(program),
    );
  }

  async upsertProgramImageForAdmin(
    id: string,
    fileBuffer: Buffer,
  ): Promise<AdminProgramDetail> {
    const program = await this.findProgram(id);
    const processed = await processProgramImage(fileBuffer);
    await this.programImageStorage.save(id, processed);
    return this.toAdminDetailWithRefs(program, await this.companyNameFor(program));
  }

  async removeProgramImageForAdmin(id: string): Promise<AdminProgramDetail> {
    const program = await this.findProgram(id);
    await this.programImageStorage.remove(id);
    return this.toAdminDetailWithRefs(program, await this.companyNameFor(program));
  }

  async publicFindAll(
    query: ListPublicProgramsQueryDto,
  ): Promise<PublicProgramDetail[]> {
    const where = await this.publicVisibilityWhere(query);
    if (where === null) return [];

    const records = await this.prisma.program.findMany({
      where,
      orderBy: [{ startDate: 'asc' }, { title: 'asc' }],
      take: PUBLIC_PROGRAMS_MAX_ITEMS,
      select: this.publicSelect(),
    });

    const hashes = await this.programImageStorage.versionHashes(
      records.map((record) => String(record.id)),
    );
    return records.map((record) =>
      this.toPublicDetail(record, hashes.get(String(record.id))),
    );
  }

  async publicFindBySlug(slug: string): Promise<PublicProgramDetail> {
    const record = await this.findVisibleBySlug(slug);
    const meta = await this.programImageStorage.getMeta(String(record.id));
    return this.toPublicDetail(record, meta?.sha256.slice(0, 8));
  }

  async publicFilterOptions(): Promise<{
    categories: Array<{ id: string; name: string; slug: string }>;
    locations: Array<{ id: string; name: string; slug: string }>;
  }> {
    const where = await this.publicVisibilityWhere({});
    if (where === null) return { categories: [], locations: [] };

    const records = await this.prisma.program.findMany({
      where,
      select: {
        category: { select: { id: true, name: true, slug: true } },
        location: { select: { id: true, name: true, slug: true } },
      },
    });

    const byName = (
      a: { name: string; id: string },
      b: { name: string; id: string },
    ) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

    const categories = new Map<string, RefRow>();
    const locations = new Map<string, RefRow>();
    for (const record of records) {
      categories.set(String(record.category.id), record.category);
      locations.set(String(record.location.id), record.location);
    }

    return {
      categories: [...categories.values()]
        .map((item) => ({
          id: String(item.id),
          name: item.name,
          slug: item.slug,
        }))
        .sort(byName),
      locations: [...locations.values()]
        .map((item) => ({
          id: String(item.id),
          name: item.name,
          slug: item.slug,
        }))
        .sort(byName),
    };
  }

  private async publicVisibilityWhere(
    query: Pick<ListPublicProgramsQueryDto, 'category' | 'search' | 'location'>,
  ): Promise<Prisma.ProgramWhereInput | null> {
    let categoryId: number | undefined;
    let locationId: number | undefined;

    if (typeof query.category === 'string' && query.category) {
      const resolved = await this.programReferencesService.resolveCategoryBySlug(
        query.category,
      );
      if (resolved === null) return null;
      categoryId = resolved;
    }

    if (typeof query.location === 'string' && query.location) {
      const resolved = await this.programReferencesService.resolveLocationBySlug(
        query.location,
      );
      if (resolved === null) return null;
      locationId = resolved;
    }

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    return {
      status: this.sqlStatus(ProgramStatus.Approved),
      isPublished: true,
      categoryId:
        categoryId === undefined ? { gt: 0 } : { gt: 0, equals: categoryId },
      locationId:
        locationId === undefined ? { gt: 0 } : { gt: 0, equals: locationId },
      ...(search ? { title: { contains: escapeLikePattern(search) } } : {}),
      OR: [
        { source: this.sqlSource(ProgramSource.Admin) },
        {
          source: this.sqlSource(ProgramSource.Institute),
          institute: {
            status: 'approved',
            isActive: true,
          },
        },
      ],
    };
  }

  private async findVisibleBySlug(slug: string): Promise<PublicProgramRecord> {
    const where = await this.publicVisibilityWhere({});
    if (where === null) throw new NotFoundException('Program not found');

    const record = await this.prisma.program.findFirst({
      where: { ...where, slug },
      select: this.publicSelect(),
    });
    if (!record) throw new NotFoundException('Program not found');
    return record;
  }

  private publicSelect() {
    return {
      id: true,
      slug: true,
      title: true,
      description: true,
      shortDescription: true,
      startDate: true,
      startTime: true,
      totalSeats: true,
      totalDays: true,
      price: true,
      currency: true,
      source: true,
      category: { select: { id: true, name: true, slug: true } },
      location: { select: { id: true, name: true, slug: true } },
    } satisfies Prisma.ProgramSelect;
  }

  private contentFilters(
    query: Pick<ListProgramsQueryDto, 'search' | 'status' | 'from' | 'to'>,
  ): Prisma.ProgramWhereInput {
    const search = query.search?.trim();
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    return {
      ...(query.status ? { status: this.sqlStatus(query.status as ProgramStatus) } : {}),
      ...(search ? { title: { contains: escapeLikePattern(search) } } : {}),
      ...(from || to
        ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } }
        : {}),
    };
  }

  private async buildContentData(
    dto: ProgramContentInput,
  ): Promise<Prisma.ProgramUncheckedUpdateInput> {
    const data: Prisma.ProgramUncheckedUpdateInput = {};
    if (dto.title !== undefined) {
      data.title = dto.title;
      data.slug = generateProgramSlug(dto.title);
    }
    if (dto.categoryId !== undefined) {
      data.categoryId = await this.programReferencesService.assertCategoryExists(
        dto.categoryId,
      );
    }
    if (dto.description !== undefined) {
      data.description = dto.description;
      data.shortDescription = deriveShortDescription(dto.description);
    }
    if (dto.startDate !== undefined) {
      data.startDate = this.toAnyStartDate(dto.startDate);
    }
    if (dto.startTime !== undefined) {
      data.startTime = dto.startTime;
    }
    if (dto.locationId !== undefined) {
      data.locationId = await this.programReferencesService.assertLocationExists(
        dto.locationId,
      );
    }
    if (dto.totalSeats !== undefined) data.totalSeats = dto.totalSeats;
    if (dto.totalDays !== undefined) data.totalDays = dto.totalDays;
    if (dto.price !== undefined) data.price = dto.price;
    return data;
  }

  private shouldResetApproval(status: SqlProgramStatus): boolean {
    return (
      status === this.sqlStatus(ProgramStatus.Approved) ||
      status === this.sqlStatus(ProgramStatus.Rejected)
    );
  }

  private async resetApprovalAfterImageChange(
    program: SqlProgram,
  ): Promise<SqlProgram> {
    if (!this.shouldResetApproval(program.status)) return program;
    return this.prisma.$transaction(async (tx) =>
      tx.program.update({
        where: { id: program.id },
        data: {
          status: this.sqlStatus(ProgramStatus.Pending),
          isPublished: false,
        },
        select: PROGRAM_SCALAR_SELECT,
      }),
    );
  }

  private imageVersion(sha256: string): string {
    return sha256.slice(0, 8);
  }

  private buildPublicImageUrl(slug: string, sha256: string): string {
    return `/api/v1/programs/${encodeURIComponent(slug)}/image?v=${this.imageVersion(sha256)}`;
  }

  private buildAdminImageUrl(id: string, sha256: string): string {
    return `/api/v1/admin/programs/${id}/image?v=${this.imageVersion(sha256)}`;
  }

  private buildInstituteImageUrl(id: string, sha256: string): string {
    return `/api/v1/institute/programs/${id}/image?v=${this.imageVersion(sha256)}`;
  }

  private toPublicDetail(
    record: PublicProgramRecord,
    sha256Prefix: string | undefined,
  ): PublicProgramDetail {
    return {
      id: String(record.id),
      slug: record.slug,
      title: record.title,
      category: {
        id: String(record.category.id),
        name: record.category.name,
        slug: record.category.slug,
      },
      description: record.description,
      shortDescription: record.shortDescription,
      startDate: record.startDate,
      startTime: record.startTime,
      location: {
        id: String(record.location.id),
        name: record.location.name,
        slug: record.location.slug,
      },
      totalSeats: record.totalSeats,
      totalDays: record.totalDays,
      price: this.toPriceNumber(record.price),
      currency: record.currency,
      source: record.source,
      imageUrl: sha256Prefix
        ? this.buildPublicImageUrl(record.slug, sha256Prefix)
        : null,
    };
  }

  private async findProgram(id: string): Promise<SqlProgram> {
    const programId = this.optionalSqlId(id);
    if (programId === null) throw new NotFoundException('Program not found');
    const program = await this.prisma.program.findUnique({
      where: { id: programId },
      select: PROGRAM_SCALAR_SELECT,
    });
    if (!program) throw new NotFoundException('Program not found');
    return program;
  }

  private async findOwned(id: string, instituteId: string): Promise<SqlProgram> {
    const programId = this.optionalSqlId(id);
    const ownerId = this.optionalSqlId(instituteId);
    if (programId === null || ownerId === null) {
      throw new NotFoundException('Program not found');
    }
    const program = await this.prisma.program.findFirst({
      where: { id: programId, instituteId: ownerId },
      select: PROGRAM_SCALAR_SELECT,
    });
    if (!program) throw new NotFoundException('Program not found');
    return program;
  }

  private async companyNameFor(program: SqlProgram): Promise<string | undefined> {
    if (program.source !== this.sqlSource(ProgramSource.Institute) || program.instituteId === null) {
      return undefined;
    }
    const names = await this.findInstituteCompanyNames([program.instituteId]);
    return names.get(String(program.instituteId));
  }

  private async findInstituteCompanyNames(ids: number[]): Promise<Map<string, string>> {
    const uniqueIds = [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))];
    if (uniqueIds.length === 0) return new Map();
    const rows = await this.prisma.instituteApplication.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, companyName: true },
    });
    return new Map(rows.map((row) => [String(row.id), row.companyName]));
  }

  private async toDetailWithRefs(record: SqlProgram): Promise<ProgramDetail> {
    const [category, location, meta] = await Promise.all([
      this.prisma.category.findUnique({ where: { id: record.categoryId } }),
      this.prisma.location.findUnique({ where: { id: record.locationId } }),
      this.programImageStorage.getMeta(String(record.id)),
    ]);
    return this.toDetail(
      record,
      meta ? this.buildInstituteImageUrl(String(record.id), meta.sha256) : null,
      category,
      location,
    );
  }

  private async toAdminDetailWithRefs(
    record: SqlProgram,
    companyName?: string,
  ): Promise<AdminProgramDetail> {
    const [category, location, meta] = await Promise.all([
      this.prisma.category.findUnique({ where: { id: record.categoryId } }),
      this.prisma.location.findUnique({ where: { id: record.locationId } }),
      this.programImageStorage.getMeta(String(record.id)),
    ]);
    return this.toAdminDetail(
      record,
      meta ? this.buildAdminImageUrl(String(record.id), meta.sha256) : null,
      companyName,
      category,
      location,
    );
  }

  private toDetail(
    record: SqlProgram,
    imageUrl: string | null,
    category?: { id: number; name: string } | null,
    location?: { id: number; name: string } | null,
  ): ProgramDetail {
    return {
      id: String(record.id),
      title: record.title,
      slug: record.slug,
      category: {
        id: String(category?.id ?? record.categoryId),
        name: category?.name ?? '',
      },
      description: record.description,
      shortDescription: record.shortDescription,
      startDate: record.startDate,
      startTime: record.startTime,
      location: {
        id: String(location?.id ?? record.locationId),
        name: location?.name ?? '',
      },
      totalSeats: record.totalSeats,
      totalDays: record.totalDays,
      price: this.toPriceNumber(record.price),
      currency: record.currency,
      source: record.source,
      institute: record.instituteId === null ? undefined : String(record.instituteId),
      status: record.status,
      isPublished: record.isPublished,
      reviewNote: record.reviewNote ?? undefined,
      reviewedAt: record.reviewedAt ?? undefined,
      reviewedBy:
        record.reviewedById === null ? undefined : String(record.reviewedById),
      imageUrl,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  private toAdminDetail(
    record: SqlProgram,
    imageUrl: string | null,
    companyName?: string,
    category?: { id: number; name: string } | null,
    location?: { id: number; name: string } | null,
  ): AdminProgramDetail {
    return {
      ...this.toDetail(record, imageUrl, category, location),
      institute: record.instituteId === null ? null : String(record.instituteId),
      ...(companyName !== undefined ? { instituteCompanyName: companyName } : {}),
    };
  }

  private toPriceNumber(value: SqlProgram['price'] | number): number {
    if (typeof value === 'number') return value;
    if (typeof value === 'string') return Number(value);
    if (value && typeof (value as { toNumber?: () => number }).toNumber === 'function') {
      return (value as { toNumber: () => number }).toNumber();
    }
    return Number(value);
  }

  private sqlSource(value: ProgramSource): SqlProgramSource {
    return value as SqlProgramSource;
  }

  private sqlStatus(value: ProgramStatus): SqlProgramStatus {
    return value as SqlProgramStatus;
  }

  private requiredSqlId(value: string): number {
    const id = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id <= 0) {
      throw new NotFoundException('Program not found');
    }
    return id;
  }

  private optionalSqlId(value: unknown): number | null {
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  private filterId(value: string, field: string): number {
    const id = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id <= 0) {
      throw invalidFilter(field, value);
    }
    return id;
  }

  private toAnyStartDate(value: string): Date {
    const parsed = parseProgramDate(value);
    if (!parsed) {
      throw new UnprocessableEntityException({
        message: 'Validation failed',
        error: 'Unprocessable Entity',
        details: [
          {
            field: 'startDate',
            messages: ['startDate must be a valid YYYY-MM-DD date'],
          },
        ],
      });
    }
    return parsed;
  }

  private toStartDate(value: string): Date {
    if (!isProgramStartDate(value)) throw invalidStartDate();
    return parseProgramDate(value)!;
  }

  private assertHasUpdates(dto: ProgramContentInput): void {
    const hasUpdates = Object.values(dto).some((value) => value !== undefined);
    if (!hasUpdates) {
      throw new UnprocessableEntityException({
        message: 'Validation failed',
        error: 'Unprocessable Entity',
        details: [
          {
            field: 'body',
            messages: ['Provide at least one program field'],
          },
        ],
      });
    }
  }

  private onlyInstituteProgramsException(): UnprocessableEntityException {
    return new UnprocessableEntityException({
      message: 'Validation failed',
      error: 'Unprocessable Entity',
      details: [
        {
          field: 'source',
          messages: ['Only institute programs can be reviewed'],
        },
      ],
    });
  }
}
