import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { RegistrationType } from '../common/constants/registration.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTrainerApplicationDto } from './dto/create-trainer-application.dto.js';
import type { UpdateTrainerApplicationDto } from './dto/update-trainer-application.dto.js';
import {
  TRAINER_CREATE_SUCCESS_MESSAGE,
  TrainerApplicationsService,
} from './trainer-applications.service.js';

function baseDto(
  overrides: Record<string, unknown> = {},
): CreateTrainerApplicationDto {
  return {
    registrationType: RegistrationType.Individual,
    fullName: 'Ada Applicant',
    email: 'ada@example.com',
    phone: '+92 300 0000000',
    city: 'Karachi',
    expertise: 'Leadership',
    yearsOfExperience: 7,
    introduction:
      'I design and deliver interactive leadership workshops for mid-level managers.',
    consentAccepted: true,
    ...overrides,
  } as CreateTrainerApplicationDto;
}

function trainerRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    registrationType: 'individual',
    fullName: 'Ada Applicant',
    organizationName: null,
    email: 'ada@example.com',
    phone: '+92 300 0000000',
    city: 'Karachi',
    professionalTitle: null,
    expertise: 'Leadership',
    yearsOfExperience: 7,
    keySkills: [{ skill: 'Coaching' }, { skill: 'Leadership' }],
    qualifications: null,
    introduction:
      'I design and deliver interactive leadership workshops for mid-level managers.',
    industryFocus: null,
    organizationSize: null,
    registrationNumber: null,
    profileUrl: null,
    consentAccepted: true,
    status: 'pending',
    adminNotes: null,
    statusUpdatedAt: null,
    statusUpdatedBy: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function setup() {
  const trainerApplication = {
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  };
  const prisma = {
    trainerApplication,
    $transaction: vi.fn(
      (callback: (tx: { trainerApplication: typeof trainerApplication }) => unknown) =>
        callback({ trainerApplication }),
    ),
  };

  return {
    service: new TrainerApplicationsService(prisma as unknown as PrismaService),
    trainerApplication,
  };
}

describe('TrainerApplicationsService (SQL)', () => {
  it('short-circuits honeypot submissions without writing to SQL', async () => {
    const { service, trainerApplication } = setup();

    const result = await service.create(
      baseDto({ website: 'https://spam.example' }),
    );

    expect(result).toEqual({
      id: null,
      message: TRAINER_CREATE_SUCCESS_MESSAGE,
    });
    expect(trainerApplication.create).not.toHaveBeenCalled();
  });

  it('trims, de-duplicates and caps skills inside one transaction', async () => {
    const { service, trainerApplication } = setup();
    trainerApplication.create.mockResolvedValue({ id: 7 });
    const skills = Array.from({ length: 25 }, (_, index) => `Skill ${index}`);
    skills[0] = '  Leadership  ';
    skills[1] = 'Leadership';

    const result = await service.create(baseDto({ keySkills: skills }));

    const expectedSkills = [
      'Leadership',
      ...Array.from({ length: 18 }, (_, index) => `Skill ${index + 2}`),
    ].map((skill, position) => ({ skill, position }));

    expect(result.id).toBe('7');
    expect(trainerApplication.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        registrationType: RegistrationType.Individual,
        keySkills: { create: expectedSkills },
      }),
    });
  });

  it('maps a composite unique violation to the friendly 409', async () => {
    const { service, trainerApplication } = setup();
    trainerApplication.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate email', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    const error = await service.create(baseDto()).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      message:
        "We've already received an application from this email. Our team will be in touch.",
    });
  });

  it('rejects fields belonging to the other registration type', async () => {
    const { service, trainerApplication } = setup();

    await expect(
      service.create(baseDto({ organizationName: 'Not an individual field' })),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(trainerApplication.create).not.toHaveBeenCalled();
  });

  it('escapes search wildcards and preserves all list filters', async () => {
    const { service, trainerApplication } = setup();
    trainerApplication.findMany.mockResolvedValue([trainerRecord()]);
    trainerApplication.count.mockResolvedValue(1);

    const result = await service.findAll({
      search: '50%_\\query',
      status: 'pending',
      registrationType: RegistrationType.Individual,
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-31T00:00:00.000Z',
      page: 2,
      limit: 5,
      sortBy: 'updatedAt',
      order: 'asc',
    } as never);

    const escaped = '50\\%\\_\\\\query';
    const where = {
      status: 'pending',
      registrationType: RegistrationType.Individual,
      createdAt: {
        gte: new Date('2026-01-01T00:00:00.000Z'),
        lte: new Date('2026-01-31T00:00:00.000Z'),
      },
      OR: [
        { fullName: { contains: escaped } },
        { organizationName: { contains: escaped } },
        { email: { contains: escaped } },
        { expertise: { contains: escaped } },
        { phone: { contains: escaped } },
        { city: { contains: escaped } },
      ],
    };

    expect(trainerApplication.findMany).toHaveBeenCalledWith({
      where,
      orderBy: { updatedAt: 'asc' },
      skip: 5,
      take: 5,
    });
    expect(trainerApplication.count).toHaveBeenCalledWith({ where });
    expect(result.meta).toEqual({ page: 2, limit: 5, total: 1, totalPages: 1 });
  });

  it('falls back to an allow-listed sort instead of using raw query input', async () => {
    const { service, trainerApplication } = setup();
    trainerApplication.findMany.mockResolvedValue([]);
    trainerApplication.count.mockResolvedValue(0);

    await service.findAll({
      sortBy: "' OR 1=1 --",
      order: 'sideways',
    } as never);

    expect(trainerApplication.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'desc' } }),
    );
  });

  it('returns SQL ids as strings with ordered skills and audit names', async () => {
    const { service, trainerApplication } = setup();
    trainerApplication.findUnique.mockResolvedValue(
      trainerRecord({
        statusUpdatedAt: new Date('2026-01-02T00:00:00.000Z'),
        statusUpdatedBy: { id: 9, name: 'Admin User' },
      }),
    );

    const detail = await service.findById('7');

    expect(trainerApplication.findUnique).toHaveBeenCalledWith({
      where: { id: 7 },
      include: {
        statusUpdatedBy: true,
        keySkills: { orderBy: { position: 'asc' } },
      },
    });
    expect(detail).toEqual(
      expect.objectContaining({
        id: '7',
        registrationType: RegistrationType.Individual,
        keySkills: ['Coaching', 'Leadership'],
        statusUpdatedBy: { id: '9', name: 'Admin User' },
      }),
    );
  });

  it('rejects non-numeric and missing SQL ids', async () => {
    const { service, trainerApplication } = setup();
    trainerApplication.findUnique.mockResolvedValue(null);

    await expect(service.findById('24-hex-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.findById('999999')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('stamps the audit actor only when the status changes', async () => {
    const { service, trainerApplication } = setup();
    trainerApplication.findUnique.mockResolvedValue(trainerRecord());
    trainerApplication.update.mockResolvedValue(
      trainerRecord({
        status: 'contacted',
        statusUpdatedAt: new Date(),
        statusUpdatedBy: { id: 9, name: 'Admin User' },
      }),
    );

    await service.update(
      '7',
      { status: 'contacted' } as UpdateTrainerApplicationDto,
      '9',
    );

    const data = trainerApplication.update.mock.calls[0][0].data;
    expect(data.status).toBe('contacted');
    expect(data.statusUpdatedAt).toBeInstanceOf(Date);
    expect(data.statusUpdatedBy).toEqual({ connect: { id: 9 } });
  });

  it('does not restamp the audit when only notes change on the same status', async () => {
    const { service, trainerApplication } = setup();
    trainerApplication.findUnique.mockResolvedValue(
      trainerRecord({ status: 'approved' }),
    );
    trainerApplication.update.mockResolvedValue(
      trainerRecord({ status: 'approved', adminNotes: 'Still approved.' }),
    );

    await service.update(
      '7',
      {
        status: 'approved',
        adminNotes: 'Still approved.',
      } as UpdateTrainerApplicationDto,
      '9',
    );

    expect(trainerApplication.update.mock.calls[0][0].data).toEqual({
      status: 'approved',
      adminNotes: 'Still approved.',
    });
  });
});
