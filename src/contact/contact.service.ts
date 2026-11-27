import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  type ContactMessageStatus as SqlContactMessageStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ContactMessageStatus } from '../common/constants/status.js';
import { SortOrder } from '../common/dto/pagination-query.dto.js';
import { escapeLikePattern } from '../common/utils/escape-like-pattern.js';
import { buildPaginationMeta } from '../common/utils/pagination.js';
import { CreateContactMessageDto } from './dto/create-contact-message.dto.js';
import { ListContactMessagesQueryDto } from './dto/list-contact-messages.dto.js';
import { UpdateContactMessageDto } from './dto/update-contact-message.dto.js';

export const CONTACT_CREATE_SUCCESS_MESSAGE =
  "Thank you for reaching out. We'll get back to you soon.";

export interface ContactMessageDetail {
  id: string;
  name: string;
  email: string;
  phone: string | undefined;
  subject: string;
  message: string;
  consentAccepted: boolean;
  status: string;
  handledAt: Date | undefined;
  handledBy: { id: string; name: string } | undefined;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateResult {
  id: string | null;
  message: string;
}

type ContactWithRelations = Prisma.ContactMessageGetPayload<{
  include: { handledBy: true };
}>;

const SORT_FIELDS = new Set(['createdAt', 'updatedAt']);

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

@Injectable()
export class ContactService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateContactMessageDto): Promise<CreateResult> {
    if (dto.website && dto.website.trim().length > 0) {
      return { id: null, message: CONTACT_CREATE_SUCCESS_MESSAGE };
    }

    const saved = await this.prisma.contactMessage.create({
      data: {
        name: dto.name,
        email: dto.email,
        ...(dto.phone ? { phone: dto.phone } : {}),
        subject: dto.subject,
        message: dto.message,
        consentAccepted: dto.consentAccepted,
      },
    });

    return { id: String(saved.id), message: CONTACT_CREATE_SUCCESS_MESSAGE };
  }

  async findAll(query: ListContactMessagesQueryDto): Promise<{
    data: unknown[];
    meta: ReturnType<typeof buildPaginationMeta>;
  }> {
    // Prisma parameterizes `contains`, but `%`, `_` and `\` must still be
    // escaped so user input cannot turn into a SQL LIKE wildcard.
    const search = query.search ? escapeLikePattern(query.search) : undefined;
    const searchFilters: Prisma.ContactMessageWhereInput[] = search
      ? [
          { name: { contains: search } },
          { email: { contains: search } },
          { subject: { contains: search } },
        ]
      : [];

    const where: Prisma.ContactMessageWhereInput = {
      ...(query.status
        ? { status: query.status as SqlContactMessageStatus }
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
    const orderBy: Prisma.ContactMessageOrderByWithRelationInput =
      sortBy === 'updatedAt' ? { updatedAt: direction } : { createdAt: direction };

    const [items, total] = await Promise.all([
      this.prisma.contactMessage.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.contactMessage.count({ where }),
    ]);

    const data = items.map((item) => ({
      id: String(item.id),
      name: item.name,
      email: item.email,
      subject: item.subject,
      status: item.status,
      createdAt: item.createdAt,
    }));

    return { data, meta: buildPaginationMeta(page, limit, total) };
  }

  async findById(id: string): Promise<ContactMessageDetail> {
    const messageId = parseNumericId(id, 'Contact message not found');
    const message = await this.prisma.contactMessage.findUnique({
      where: { id: messageId },
      include: { handledBy: true },
    });

    if (!message) {
      throw new NotFoundException('Contact message not found');
    }

    return this.toDetail(message);
  }

  async update(
    id: string,
    dto: UpdateContactMessageDto,
    adminId: string,
  ): Promise<ContactMessageDetail> {
    const messageId = parseNumericId(id, 'Contact message not found');
    const adminNumericId = parseNumericId(adminId, 'Admin not found');

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.contactMessage.findUnique({
        where: { id: messageId },
      });

      if (!current) {
        throw new NotFoundException('Contact message not found');
      }

      const data: Prisma.ContactMessageUpdateInput = { status: dto.status };

      if (dto.status !== current.status) {
        if (dto.status === ContactMessageStatus.Handled) {
          data.handledAt = new Date();
          data.handledBy = { connect: { id: adminNumericId } };
        } else {
          data.handledAt = null;
          data.handledBy = { disconnect: true };
        }
      }

      const updated = await tx.contactMessage.update({
        where: { id: messageId },
        data,
        include: { handledBy: true },
      });

      return this.toDetail(updated);
    });
  }

  private toDetail(message: ContactWithRelations): ContactMessageDetail {
    return {
      id: String(message.id),
      name: message.name,
      email: message.email,
      phone: optional(message.phone),
      subject: message.subject,
      message: message.message,
      consentAccepted: message.consentAccepted,
      status: message.status,
      handledAt: optional(message.handledAt),
      handledBy: message.handledBy
        ? {
            id: String(message.handledBy.id),
            name: message.handledBy.name,
          }
        : undefined,
      createdAt: message.createdAt,
      updatedAt: message.updatedAt,
    };
  }
}
