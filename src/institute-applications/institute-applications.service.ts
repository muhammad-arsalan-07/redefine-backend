import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  Prisma,
  type ApplicationStatus as SqlApplicationStatus,
  type InstituteApplication as SqlInstituteApplication,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword } from '../auth/password-policy.js';
import { ApplicationStatus } from '../common/constants/status.js';
import {
  LOCKOUT_DURATION_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from '../institute-auth/institute-auth.constants.js';
import { SortOrder } from '../common/dto/pagination-query.dto.js';
import { escapeLikePattern } from '../common/utils/escape-like-pattern.js';
import { buildPaginationMeta } from '../common/utils/pagination.js';
import { CreateInstituteApplicationDto } from './dto/create-institute-application.dto.js';
import { ListInstituteApplicationsQueryDto } from './dto/list-institute-applications.dto.js';
import { UpdateInstituteApplicationDto } from './dto/update-institute-application.dto.js';

export const INSTITUTE_CREATE_SUCCESS_MESSAGE =
  'Thank you! The RE-DEFINE team will contact you.';

export interface InstituteApplicationDetail {
  id: string;
  companyName: string;
  contactPersonName: string;
  email: string;
  phone: string;
  industry: string;
  requirements: string;
  message: string | undefined;
  consentAccepted: boolean;
  status: string;
  adminNotes: string | undefined;
  reviewNote: string | undefined;
  hasPassword: boolean;
  isActive: boolean;
  approvedAt: Date | undefined;
  mustChangePassword: boolean;
  statusUpdatedAt: Date | undefined;
  statusUpdatedBy: { id: string; name: string } | undefined;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TemporaryPasswordResult {
  /** Plaintext is returned only by the issuing response and is never stored. */
  temporaryPassword: string;
}

export interface CreateResult {
  id: string | null;
  message: string;
}

type InstituteWithAudit = Prisma.InstituteApplicationGetPayload<{
  include: { statusUpdatedBy: true };
}>;

const SORT_FIELDS = new Set(['createdAt', 'updatedAt']);

function hasStoredPassword(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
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

function companyNameKey(companyName: string): string {
  return companyName.toLowerCase().replace(/\s+/g, ' ').trim();
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class InstituteApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateInstituteApplicationDto): Promise<CreateResult> {
    if (dto.website && dto.website.trim().length > 0) {
      return { id: null, message: INSTITUTE_CREATE_SUCCESS_MESSAGE };
    }

    // The plaintext password exists only in this call frame: it is hashed with
    // the shared argon2id helper and never spread into a response or log.
    const passwordHash = await hashPassword(dto.password);

    try {
      const saved = await this.prisma.instituteApplication.create({
        data: {
          companyName: dto.companyName,
          companyNameKey: companyNameKey(dto.companyName),
          contactPersonName: dto.contactPersonName,
          email: dto.email,
          phone: dto.phone,
          industry: dto.industry,
          requirements: dto.requirements,
          ...(dto.message ? { message: dto.message } : {}),
          consentAccepted: dto.consentAccepted,
          passwordHash,
          status: ApplicationStatus.Pending as SqlApplicationStatus,
        },
      });

      return {
        id: String(saved.id),
        message: INSTITUTE_CREATE_SUCCESS_MESSAGE,
      };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          'We already have a registration for this company. Use the Contact page to share additional details.',
        );
      }

      throw error;
    }
  }

  async findAll(query: ListInstituteApplicationsQueryDto): Promise<{
    data: unknown[];
    meta: ReturnType<typeof buildPaginationMeta>;
  }> {
    // Prisma parameterizes `contains`, but `%`, `_` and `\` must still be
    // escaped so user input cannot turn into a SQL LIKE wildcard.
    const search = query.search ? escapeLikePattern(query.search) : undefined;
    const searchFilters: Prisma.InstituteApplicationWhereInput[] = search
      ? [
          { companyName: { contains: search } },
          { contactPersonName: { contains: search } },
          { email: { contains: search } },
          { industry: { contains: search } },
        ]
      : [];

    const where: Prisma.InstituteApplicationWhereInput = {
      ...(query.status
        ? { status: query.status as SqlApplicationStatus }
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
    const orderBy: Prisma.InstituteApplicationOrderByWithRelationInput =
      sortBy === 'updatedAt' ? { updatedAt: direction } : { createdAt: direction };

    const [items, total] = await Promise.all([
      this.prisma.instituteApplication.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.instituteApplication.count({ where }),
    ]);

    const data = items.map((item) => ({
      id: String(item.id),
      companyName: item.companyName,
      contactPersonName: item.contactPersonName,
      email: item.email,
      industry: item.industry,
      status: item.status,
      // Null SQL columns serialize as absent keys so the M1 admin-list
      // envelope is unchanged.
      reviewNote: optional(item.reviewNote),
      hasPassword: hasStoredPassword(item.passwordHash),
      isActive: item.isActive,
      approvedAt: optional(item.approvedAt),
      mustChangePassword: item.mustChangePassword,
      createdAt: item.createdAt,
    }));

    return { data, meta: buildPaginationMeta(page, limit, total) };
  }

  async findById(id: string): Promise<InstituteApplicationDetail> {
    const applicationId = parseNumericId(
      id,
      'Institute application not found',
    );
    const application = await this.prisma.instituteApplication.findUnique({
      where: { id: applicationId },
      include: { statusUpdatedBy: true },
    });

    if (!application) {
      throw new NotFoundException('Institute application not found');
    }

    return this.toDetail(application);
  }

  async update(
    id: string,
    dto: UpdateInstituteApplicationDto,
    adminId: string,
  ): Promise<InstituteApplicationDetail> {
    if (
      !dto.status &&
      dto.adminNotes === undefined &&
      dto.reviewNote === undefined
    ) {
      throw new UnprocessableEntityException(
        'Provide at least one of status, adminNotes or reviewNote',
      );
    }

    const applicationId = parseNumericId(
      id,
      'Institute application not found',
    );
    const adminNumericId = parseNumericId(adminId, 'Admin not found');

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.instituteApplication.findUnique({
        where: { id: applicationId },
      });

      if (!current) {
        throw new NotFoundException('Institute application not found');
      }

      const data: Prisma.InstituteApplicationUpdateInput = {};

      if (dto.status) {
        data.status = dto.status as SqlApplicationStatus;

        if (dto.status !== current.status) {
          data.statusUpdatedAt = new Date();
          data.statusUpdatedBy = { connect: { id: adminNumericId } };

          if (dto.status === ApplicationStatus.Approved) {
            data.approvedAt = new Date();
            data.approvedBy = { connect: { id: adminNumericId } };
          } else if (current.status === ApplicationStatus.Approved) {
            // Leaving approved revokes every token issued for this account.
            data.tokenVersion = { increment: 1 };
          }
        }
      }

      if (dto.adminNotes !== undefined) {
        data.adminNotes = dto.adminNotes;
      }

      if (dto.reviewNote !== undefined) {
        data.reviewNote = dto.reviewNote;
      }

      const updated = await tx.instituteApplication.update({
        where: { id: applicationId },
        data,
        include: { statusUpdatedBy: true },
      });

      return this.toDetail(updated);
    });
  }

  async setAccountActive(
    id: string,
    isActive: boolean,
  ): Promise<InstituteApplicationDetail> {
    const applicationId = parseNumericId(
      id,
      'Institute application not found',
    );

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.instituteApplication.findUnique({
        where: { id: applicationId },
      });

      if (!current) {
        throw new NotFoundException('Institute application not found');
      }

      const updated = await tx.instituteApplication.update({
        where: { id: applicationId },
        data: {
          isActive,
          ...(!isActive && current.isActive
            ? { tokenVersion: { increment: 1 } }
            : {}),
        },
        include: { statusUpdatedBy: true },
      });

      return this.toDetail(updated);
    });
  }

  async issueTemporaryPassword(
    id: string,
  ): Promise<TemporaryPasswordResult> {
    const applicationId = parseNumericId(
      id,
      'Institute application not found',
    );

    // 24 random bytes become a 32-character base64url string. The plaintext is
    // never persisted, logged or returned by any other endpoint.
    const temporaryPassword = randomBytes(24).toString('base64url');
    const passwordHash = await hashPassword(temporaryPassword);

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.instituteApplication.findUnique({
        where: { id: applicationId },
        select: { id: true },
      });

      if (!current) {
        throw new NotFoundException('Institute application not found');
      }

      await tx.instituteApplication.update({
        where: { id: applicationId },
        data: {
          passwordHash,
          mustChangePassword: true,
          tokenVersion: { increment: 1 },
        },
      });
    });

    return { temporaryPassword };
  }

  findByEmailWithPassword(
    email: string,
  ): Promise<SqlInstituteApplication | null> {
    return this.prisma.instituteApplication.findFirst({
      where: { email: email.trim().toLowerCase() },
    });
  }

  findByIdForAuth(id: string): Promise<SqlInstituteApplication | null> {
    if (!/^\d+$/.test(id)) {
      return Promise.resolve(null);
    }

    const applicationId = Number(id);
    if (!Number.isSafeInteger(applicationId) || applicationId <= 0) {
      return Promise.resolve(null);
    }

    return this.prisma.instituteApplication.findUnique({
      where: { id: applicationId },
    });
  }

  findByIdWithPassword(id: string): Promise<SqlInstituteApplication> {
    return this.findWithPasswordHash(id);
  }

  /** Atomically increments the counter and only then applies the lock. */
  async recordFailedLogin(
    id: number,
    now: Date = new Date(),
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.instituteApplication.update({
        where: { id },
        data: { failedLoginAttempts: { increment: 1 } },
        select: { failedLoginAttempts: true, lockUntil: true },
      });

      if (
        updated.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS &&
        !updated.lockUntil
      ) {
        await tx.instituteApplication.update({
          where: { id },
          data: { lockUntil: new Date(now.getTime() + LOCKOUT_DURATION_MS) },
        });
      }
    });
  }

  async clearExpiredLoginLock(id: number): Promise<void> {
    await this.prisma.instituteApplication.update({
      where: { id },
      data: { failedLoginAttempts: 0, lockUntil: null },
    });
  }

  async recordSuccessfulLogin(
    id: number,
    now: Date = new Date(),
  ): Promise<SqlInstituteApplication> {
    return this.prisma.instituteApplication.update({
      where: { id },
      data: {
        failedLoginAttempts: 0,
        lockUntil: null,
        lastLoginAt: now,
      },
    });
  }

  async changePassword(
    id: number,
    passwordHash: string,
  ): Promise<SqlInstituteApplication> {
    return this.prisma.instituteApplication.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: false,
        tokenVersion: { increment: 1 },
      },
    });
  }

  private async findWithPasswordHash(
    id: string,
  ): Promise<SqlInstituteApplication> {
    const applicationId = parseNumericId(
      id,
      'Institute application not found',
    );
    const application = await this.prisma.instituteApplication.findUnique({
      where: { id: applicationId },
    });

    if (!application) {
      throw new NotFoundException('Institute application not found');
    }

    return application;
  }

  private toDetail(application: InstituteWithAudit): InstituteApplicationDetail {
    return {
      id: String(application.id),
      companyName: application.companyName,
      contactPersonName: application.contactPersonName,
      email: application.email,
      phone: application.phone,
      industry: application.industry,
      requirements: application.requirements,
      message: optional(application.message),
      consentAccepted: application.consentAccepted,
      status: application.status,
      adminNotes: optional(application.adminNotes),
      reviewNote: optional(application.reviewNote),
      hasPassword: hasStoredPassword(application.passwordHash),
      isActive: application.isActive,
      approvedAt: optional(application.approvedAt),
      mustChangePassword: application.mustChangePassword,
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
