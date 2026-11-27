import { NotFoundException } from '@nestjs/common';
import { ContactMessageStatus } from '../common/constants/status.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { CreateContactMessageDto } from './dto/create-contact-message.dto.js';
import type { UpdateContactMessageDto } from './dto/update-contact-message.dto.js';
import {
  CONTACT_CREATE_SUCCESS_MESSAGE,
  ContactService,
} from './contact.service.js';

function baseDto(
  overrides: Record<string, unknown> = {},
): CreateContactMessageDto {
  return {
    name: 'Alice Sender',
    email: 'alice@example.com',
    phone: '+92 321 0000000',
    subject: 'Leadership workshop enquiry',
    message:
      'Hello, we would like to know about customized leadership programs.',
    consentAccepted: true,
    ...overrides,
  } as CreateContactMessageDto;
}

function contactRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    name: 'Alice Sender',
    email: 'alice@example.com',
    phone: '+92 321 0000000',
    subject: 'Leadership workshop enquiry',
    message:
      'Hello, we would like to know about customized leadership programs.',
    consentAccepted: true,
    status: ContactMessageStatus.New,
    handledAt: null,
    handledBy: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function setup() {
  const contactMessage = {
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  };
  const prisma = {
    contactMessage,
    $transaction: vi.fn(
      (callback: (tx: { contactMessage: typeof contactMessage }) => unknown) =>
        callback({ contactMessage }),
    ),
  };

  return {
    service: new ContactService(prisma as unknown as PrismaService),
    contactMessage,
  };
}

describe('ContactService (SQL)', () => {
  it('short-circuits honeypot submissions without writing to SQL', async () => {
    const { service, contactMessage } = setup();

    const result = await service.create(
      baseDto({ website: 'https://spam.example' }),
    );

    expect(result).toEqual({
      id: null,
      message: CONTACT_CREATE_SUCCESS_MESSAGE,
    });
    expect(contactMessage.create).not.toHaveBeenCalled();
  });

  it('persists a public message and returns its string id', async () => {
    const { service, contactMessage } = setup();
    contactMessage.create.mockResolvedValue({ id: 5 });

    const result = await service.create(baseDto());

    expect(result).toEqual({
      id: '5',
      message: CONTACT_CREATE_SUCCESS_MESSAGE,
    });
    expect(contactMessage.create).toHaveBeenCalledWith({
      data: {
        name: 'Alice Sender',
        email: 'alice@example.com',
        phone: '+92 321 0000000',
        subject: 'Leadership workshop enquiry',
        message:
          'Hello, we would like to know about customized leadership programs.',
        consentAccepted: true,
      },
    });
  });

  it('escapes search wildcards and preserves all list filters', async () => {
    const { service, contactMessage } = setup();
    contactMessage.findMany.mockResolvedValue([contactRecord()]);
    contactMessage.count.mockResolvedValue(1);

    const result = await service.findAll({
      search: '50%_\\query',
      status: ContactMessageStatus.New,
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-31T00:00:00.000Z',
      page: 2,
      limit: 5,
      sortBy: 'updatedAt',
      order: 'asc',
    } as never);

    const escaped = '50\\%\\_\\\\query';
    const where = {
      status: ContactMessageStatus.New,
      createdAt: {
        gte: new Date('2026-01-01T00:00:00.000Z'),
        lte: new Date('2026-01-31T00:00:00.000Z'),
      },
      OR: [
        { name: { contains: escaped } },
        { email: { contains: escaped } },
        { subject: { contains: escaped } },
      ],
    };

    expect(contactMessage.findMany).toHaveBeenCalledWith({
      where,
      orderBy: { updatedAt: 'asc' },
      skip: 5,
      take: 5,
    });
    expect(contactMessage.count).toHaveBeenCalledWith({ where });
    expect(result.meta).toEqual({ page: 2, limit: 5, total: 1, totalPages: 1 });
  });

  it('falls back to an allow-listed sort instead of using raw query input', async () => {
    const { service, contactMessage } = setup();
    contactMessage.findMany.mockResolvedValue([]);
    contactMessage.count.mockResolvedValue(0);

    await service.findAll({
      sortBy: "' OR 1=1 --",
      order: 'sideways',
    } as never);

    expect(contactMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'desc' } }),
    );
  });

  it('returns SQL ids as strings with the resolved audit name', async () => {
    const { service, contactMessage } = setup();
    contactMessage.findUnique.mockResolvedValue(
      contactRecord({
        status: ContactMessageStatus.Handled,
        handledAt: new Date('2026-01-02T00:00:00.000Z'),
        handledBy: { id: 9, name: 'Admin User' },
      }),
    );

    const detail = await service.findById('5');

    expect(contactMessage.findUnique).toHaveBeenCalledWith({
      where: { id: 5 },
      include: { handledBy: true },
    });
    expect(detail).toEqual(
      expect.objectContaining({
        id: '5',
        status: ContactMessageStatus.Handled,
        handledBy: { id: '9', name: 'Admin User' },
      }),
    );
  });

  it('rejects non-numeric and missing SQL ids', async () => {
    const { service, contactMessage } = setup();
    contactMessage.findUnique.mockResolvedValue(null);

    await expect(service.findById('24-hex-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.findById('999999')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('stamps handledAt and the admin when a message is handled', async () => {
    const { service, contactMessage } = setup();
    contactMessage.findUnique.mockResolvedValue(contactRecord());
    contactMessage.update.mockResolvedValue(
      contactRecord({
        status: ContactMessageStatus.Handled,
        handledAt: new Date(),
        handledBy: { id: 9, name: 'Admin User' },
      }),
    );

    await service.update(
      '5',
      { status: ContactMessageStatus.Handled } as UpdateContactMessageDto,
      '9',
    );

    const data = contactMessage.update.mock.calls[0][0].data;
    expect(data.status).toBe(ContactMessageStatus.Handled);
    expect(data.handledAt).toBeInstanceOf(Date);
    expect(data.handledBy).toEqual({ connect: { id: 9 } });
  });

  it('clears handledAt and the admin when a message is reopened', async () => {
    const { service, contactMessage } = setup();
    contactMessage.findUnique.mockResolvedValue(
      contactRecord({
        status: ContactMessageStatus.Handled,
        handledAt: new Date(),
        handledBy: { id: 9, name: 'Admin User' },
      }),
    );
    contactMessage.update.mockResolvedValue(contactRecord());

    await service.update(
      '5',
      { status: ContactMessageStatus.New } as UpdateContactMessageDto,
      '9',
    );

    expect(contactMessage.update.mock.calls[0][0].data).toEqual({
      status: ContactMessageStatus.New,
      handledAt: null,
      handledBy: { disconnect: true },
    });
  });

  it('does not change a message whose status is already the same', async () => {
    const { service, contactMessage } = setup();
    contactMessage.findUnique.mockResolvedValue(
      contactRecord({ status: ContactMessageStatus.Handled }),
    );
    contactMessage.update.mockResolvedValue(
      contactRecord({ status: ContactMessageStatus.Handled }),
    );

    await service.update(
      '5',
      { status: ContactMessageStatus.Handled } as UpdateContactMessageDto,
      '9',
    );

    expect(contactMessage.update.mock.calls[0][0].data).toEqual({
      status: ContactMessageStatus.Handled,
    });
  });
});
