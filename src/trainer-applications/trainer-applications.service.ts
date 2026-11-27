import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  Prisma,
  type ApplicationStatus as SqlApplicationStatus,
  type RegistrationType as SqlRegistrationType,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  RegistrationType,
  type OrganizationSize,
} from '../common/constants/registration.js';
import { SortOrder } from '../common/dto/pagination-query.dto.js';
import type { ValidationErrorDetail } from '../common/pipes/validation-exception.factory.js';
import { escapeLikePattern } from '../common/utils/escape-like-pattern.js';
import { buildPaginationMeta } from '../common/utils/pagination.js';
import { CreateTrainerApplicationDto } from './dto/create-trainer-application.dto.js';
import { ListTrainerApplicationsQueryDto } from './dto/list-trainer-applications.dto.js';
import { UpdateTrainerApplicationDto } from './dto/update-trainer-application.dto.js';

export const TRAINER_CREATE_SUCCESS_MESSAGE =
  'Thank you! The RE-DEFINE team will contact you.';

export interface TrainerApplicationDetail {
  id: string;
  registrationType: RegistrationType;
  displayName: string;
  fullName?: string;
  organizationName?: string;
  email: string;
  phone: string;
  city?: string;
  professionalTitle?: string;
  expertise?: string;
  yearsOfExperience?: number;
  keySkills: string[];
  qualifications?: string;
  introduction: string;
  industryFocus?: string;
  organizationSize?: OrganizationSize;
  registrationNumber?: string;
  profileUrl?: string;
  consentAccepted: boolean;
  status: string;
  adminNotes?: string;
  statusUpdatedAt?: Date;
  statusUpdatedBy: { id: string; name: string } | undefined;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateResult {
  id: string | null;
  message: string;
}

type TrainerWithRelations = Prisma.TrainerApplicationGetPayload<{
  include: { statusUpdatedBy: true; keySkills: true };
}>;

const SORT_FIELDS = new Set(['createdAt', 'updatedAt']);

function hasValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '') {
    return false;
  }

  return !Array.isArray(value) || value.length > 0;
}

function optional<T>(value: T | null | undefined): T | undefined {
  return value ?? undefined;
}

function parseNumericId(value: string, notFoundMessage: string): number {
  if (!/^\d+$/.test(value)) {
    throw new NotFoundException(notFoundMessage);
  }

  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new NotFoundException(notFoundMessage);
  }

  return id;
}

/** Defense in depth: DTOs normalize and cap skills, but direct callers do too. */
function normalizeSkills(skills: string[] | undefined): string[] {
  if (!skills) {
    return [];
  }

  return [
    ...new Set(
      skills
        .map((skill) => skill.trim())
        .filter((skill) => skill.length > 0)
        .slice(0, 20),
    ),
  ].slice(0, 20);
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class TrainerApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateTrainerApplicationDto): Promise<CreateResult> {
    if (dto.website && dto.website.trim().length > 0) {
      return { id: null, message: TRAINER_CREATE_SUCCESS_MESSAGE };
    }

    const registrationType =
      dto.registrationType ?? RegistrationType.Individual;

    this.assertTypeSpecificFields(dto, registrationType);

    const skills = normalizeSkills(dto.keySkills);
    const data: Prisma.TrainerApplicationCreateInput = {
      registrationType: registrationType as SqlRegistrationType,
      email: dto.email,
      phone: dto.phone,
      city: dto.city,
      introduction: dto.introduction,
      consentAccepted: dto.consentAccepted,
      keySkills: {
        create: skills.map((skill, position) => ({ skill, position })),
      },
      ...(dto.fullName ? { fullName: dto.fullName } : {}),
      ...(dto.professionalTitle
        ? { professionalTitle: dto.professionalTitle }
        : {}),
      ...(dto.expertise ? { expertise: dto.expertise } : {}),
      ...(dto.yearsOfExperience !== undefined
        ? { yearsOfExperience: dto.yearsOfExperience }
        : {}),
      ...(dto.organizationName
        ? { organizationName: dto.organizationName }
        : {}),
      ...(dto.industryFocus ? { industryFocus: dto.industryFocus } : {}),
      ...(dto.organizationSize
        ? { organizationSize: dto.organizationSize }
        : {}),
      ...(dto.registrationNumber
        ? { registrationNumber: dto.registrationNumber }
        : {}),
    };

    try {
      // The parent and its skill rows are written in one transaction; a failed
      // child insert rolls the application back.
      const created = await this.prisma.$transaction((tx) =>
        tx.trainerApplication.create({ data }),
      );

      return { id: String(created.id), message: TRAINER_CREATE_SUCCESS_MESSAGE };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          "We've already received an application from this email. Our team will be in touch.",
        );
      }

      throw error;
    }
  }

  async findAll(query: ListTrainerApplicationsQueryDto): Promise<{
    data: unknown[];
    meta: ReturnType<typeof buildPaginationMeta>;
  }> {
    // Prisma parameterizes `contains`, but `%`, `_` and `\` must still be
    // escaped so user input cannot turn into a SQL LIKE wildcard.
    const search = query.search ? escapeLikePattern(query.search) : undefined;
    const searchFilters: Prisma.TrainerApplicationWhereInput[] = search
      ? [
          { fullName: { contains: search } },
          { organizationName: { contains: search } },
          { email: { contains: search } },
          { expertise: { contains: search } },
          { phone: { contains: search } },
          { city: { contains: search } },
        ]
      : [];

    const where: Prisma.TrainerApplicationWhereInput = {
      ...(query.status
        ? { status: query.status as SqlApplicationStatus }
        : {}),
      ...(query.registrationType
        ? { registrationType: query.registrationType as SqlRegistrationType }
        : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(searchFilters.length > 0 ? { OR: searchFilters } : {}),
    };

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const sortBy = SORT_FIELDS.has(query.sortBy) ? query.sortBy : 'createdAt';
    const direction = query.order === SortOrder.Asc ? 'asc' : 'desc';
    const orderBy: Prisma.TrainerApplicationOrderByWithRelationInput =
      sortBy === 'updatedAt' ? { updatedAt: direction } : { createdAt: direction };

    const [items, total] = await Promise.all([
      this.prisma.trainerApplication.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.trainerApplication.count({ where }),
    ]);

    const data = items.map((item) => {
      const registrationType = item.registrationType;
      const displayName =
        registrationType === RegistrationType.Institute
          ? (item.organizationName ?? item.fullName ?? '')
          : (item.fullName ?? item.organizationName ?? '');

      return {
        id: String(item.id),
        registrationType,
        displayName,
        fullName: optional(item.fullName),
        organizationName: optional(item.organizationName),
        email: item.email,
        phone: item.phone,
        city: item.city,
        organizationSize: optional(item.organizationSize),
        expertise: optional(item.expertise),
        yearsOfExperience: optional(item.yearsOfExperience),
        status: item.status,
        createdAt: item.createdAt,
      };
    });

    return { data, meta: buildPaginationMeta(page, limit, total) };
  }

  async findById(id: string): Promise<TrainerApplicationDetail> {
    const applicationId = parseNumericId(
      id,
      'Trainer application not found',
    );
    const application = await this.prisma.trainerApplication.findUnique({
      where: { id: applicationId },
      include: {
        statusUpdatedBy: true,
        keySkills: { orderBy: { position: 'asc' } },
      },
    });

    if (!application) {
      throw new NotFoundException('Trainer application not found');
    }

    return this.toDetail(application);
  }

  async update(
    id: string,
    dto: UpdateTrainerApplicationDto,
    adminId: string,
  ): Promise<TrainerApplicationDetail> {
    if (!dto.status && dto.adminNotes === undefined) {
      throw new UnprocessableEntityException(
        'Provide at least one of status or adminNotes',
      );
    }

    const applicationId = parseNumericId(
      id,
      'Trainer application not found',
    );
    const adminNumericId = parseNumericId(adminId, 'Admin not found');

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.trainerApplication.findUnique({
        where: { id: applicationId },
      });

      if (!current) {
        throw new NotFoundException('Trainer application not found');
      }

      const data: Prisma.TrainerApplicationUpdateInput = {};

      if (dto.status) {
        data.status = dto.status as SqlApplicationStatus;

        if (dto.status !== current.status) {
          data.statusUpdatedAt = new Date();
          data.statusUpdatedBy = { connect: { id: adminNumericId } };
        }
      }

      if (dto.adminNotes !== undefined) {
        data.adminNotes = dto.adminNotes;
      }

      const updated = await tx.trainerApplication.update({
        where: { id: applicationId },
        data,
        include: {
          statusUpdatedBy: true,
          keySkills: { orderBy: { position: 'asc' } },
        },
      });

      return this.toDetail(updated);
    });
  }

  /**
   * Rejects fields that belong to the other registration type. The DTO skips
   * validation for the hidden type, so this guard returns the same 422 shape
   * as class-validator. The password value is validated but never persisted.
   */
  private assertTypeSpecificFields(
    dto: CreateTrainerApplicationDto,
    registrationType: RegistrationType,
  ): void {
    const forbidden: [string, unknown][] =
      registrationType === RegistrationType.Individual
        ? [
            ['organizationName', dto.organizationName],
            ['industryFocus', dto.industryFocus],
            ['organizationSize', dto.organizationSize],
            ['registrationNumber', dto.registrationNumber],
            ['password', dto.password],
          ]
        : [
            ['fullName', dto.fullName],
            ['professionalTitle', dto.professionalTitle],
            ['expertise', dto.expertise],
            ['yearsOfExperience', dto.yearsOfExperience],
            ['keySkills', dto.keySkills],
          ];

    const details: ValidationErrorDetail[] = forbidden
      .filter(([, value]) => hasValue(value))
      .map(([field]) => ({
        field,
        messages: [
          `${field} is not accepted for ${registrationType} registrations.`,
        ],
      }));

    if (details.length > 0) {
      throw new UnprocessableEntityException({
        message: 'Validation failed',
        error: 'Unprocessable Entity',
        details,
      });
    }
  }

  private toDetail(application: TrainerWithRelations): TrainerApplicationDetail {
    const registrationType = application.registrationType;
    const displayName =
      registrationType === RegistrationType.Institute
        ? (application.organizationName ?? application.fullName ?? '')
        : (application.fullName ?? application.organizationName ?? '');

    return {
      id: String(application.id),
      registrationType:
        application.registrationType === RegistrationType.Institute
          ? RegistrationType.Institute
          : RegistrationType.Individual,
      displayName,
      fullName: optional(application.fullName),
      organizationName: optional(application.organizationName),
      email: application.email,
      phone: application.phone,
      city: application.city,
      professionalTitle: optional(application.professionalTitle),
      expertise: optional(application.expertise),
      yearsOfExperience: optional(application.yearsOfExperience),
      keySkills: application.keySkills.map((skill) => skill.skill),
      qualifications: optional(application.qualifications),
      introduction: application.introduction,
      industryFocus: optional(application.industryFocus),
      organizationSize: optional(application.organizationSize) as
        | OrganizationSize
        | undefined,
      registrationNumber: optional(application.registrationNumber),
      profileUrl: optional(application.profileUrl),
      consentAccepted: application.consentAccepted,
      status: application.status,
      adminNotes: optional(application.adminNotes),
      statusUpdatedAt: optional(application.statusUpdatedAt),
      statusUpdatedBy: application.statusUpdatedBy
        ? {
            id: String(application.statusUpdatedBy.id),
            name: application.statusUpdatedBy.name,
          }
        : undefined,
      createdAt: application.createdAt,
      updatedAt: application.updatedAt,
    };
  }
}
