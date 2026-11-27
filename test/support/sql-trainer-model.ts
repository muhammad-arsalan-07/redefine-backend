import {
  Prisma,
  type ApplicationStatus as SqlApplicationStatus,
  type RegistrationType as SqlRegistrationType,
  type TrainerApplication as SqlTrainerApplication,
} from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * E2E fixture adapter that seeds the SQL `trainer_applications` table using
 * the shared fixture setup shape.
 */
export const SQL_TRAINER_MODEL = Symbol('SQL_TRAINER_MODEL');

export interface SqlTrainerTestDocument {
  id: number;
  _id: string;
  registrationType: SqlRegistrationType;
  fullName?: string;
  email: string;
  phone: string;
  city: string;
  professionalTitle?: string;
  expertise?: string;
  yearsOfExperience?: number;
  keySkills: string[];
  qualifications?: string;
  introduction: string;
  organizationName?: string;
  industryFocus?: string;
  organizationSize?: string;
  registrationNumber?: string;
  profileUrl?: string;
  consentAccepted: boolean;
  status: SqlApplicationStatus;
  adminNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

type TrainerWithSkills = SqlTrainerApplication & {
  keySkills: Array<{ skill: string; position: number }>;
};

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function requiredString(value: unknown, fallback: string): string {
  return optionalString(value) ?? fallback;
}

function parseId(id: string | number): number {
  const value = typeof id === 'number' ? id : Number(id);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`Invalid SQL trainer application id: ${String(id)}`);
  }
  return value;
}

export class SqlTrainerTestModel {
  constructor(private readonly prisma: PrismaService) {}

  async deleteMany(_where?: unknown): Promise<number> {
    await this.prisma.trainerApplicationSkill.deleteMany();
    return (await this.prisma.trainerApplication.deleteMany()).count;
  }

  async countDocuments(): Promise<number> {
    return this.prisma.trainerApplication.count();
  }

  async findOne(where: { email?: string }): Promise<SqlTrainerTestDocument | null> {
    const record = await this.prisma.trainerApplication.findFirst({
      where: where.email ? { email: where.email } : {},
      include: { keySkills: { orderBy: { position: 'asc' } } },
    });
    return record ? toDocument(record) : null;
  }

  async findById(id: string | number): Promise<SqlTrainerTestDocument | null> {
    const record = await this.prisma.trainerApplication.findUnique({
      where: { id: parseId(id) },
      include: { keySkills: { orderBy: { position: 'asc' } } },
    });
    return record ? toDocument(record) : null;
  }

  async create(data: Record<string, unknown> = {}): Promise<SqlTrainerTestDocument> {
    const skills = Array.isArray(data.keySkills)
      ? [...new Set(data.keySkills.map((skill) => String(skill).trim()))].filter(
          (skill) => skill.length > 0,
        )
      : [];

    const createData: Prisma.TrainerApplicationCreateInput = {
      registrationType:
        (data.registrationType as SqlRegistrationType | undefined) ??
        'individual',
      fullName: optionalString(data.fullName),
      email: String(data.email),
      phone: requiredString(data.phone, '+92 300 0000000'),
      city: requiredString(data.city, 'Karachi'),
      professionalTitle: optionalString(data.professionalTitle),
      expertise: optionalString(data.expertise),
      yearsOfExperience:
        typeof data.yearsOfExperience === 'number'
          ? data.yearsOfExperience
          : undefined,
      qualifications: optionalString(data.qualifications),
      introduction: requiredString(
        data.introduction,
        'I design and deliver interactive leadership workshops for mid-level managers.',
      ),
      organizationName: optionalString(data.organizationName),
      industryFocus: optionalString(data.industryFocus),
      organizationSize: optionalString(data.organizationSize),
      registrationNumber: optionalString(data.registrationNumber),
      profileUrl: optionalString(data.profileUrl),
      consentAccepted: data.consentAccepted === true,
      status: (data.status as SqlApplicationStatus | undefined) ?? 'pending',
      adminNotes: optionalString(data.adminNotes),
      keySkills: {
        create: skills.slice(0, 20).map((skill, position) => ({ skill, position })),
      },
      ...(data.createdAt instanceof Date ? { createdAt: data.createdAt } : {}),
      ...(data.updatedAt instanceof Date ? { updatedAt: data.updatedAt } : {}),
    };

    const created = await this.prisma.trainerApplication.create({
      data: createData,
      include: { keySkills: { orderBy: { position: 'asc' } } },
    });

    return toDocument(created);
  }
}

function toDocument(record: TrainerWithSkills): SqlTrainerTestDocument {
  const document: SqlTrainerTestDocument = {
    id: record.id,
    _id: String(record.id),
    registrationType: record.registrationType,
    email: record.email,
    phone: record.phone,
    city: record.city,
    keySkills: record.keySkills.map((skill) => skill.skill),
    introduction: record.introduction,
    consentAccepted: record.consentAccepted,
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };

  const optionalFields = [
    'fullName',
    'professionalTitle',
    'expertise',
    'qualifications',
    'organizationName',
    'industryFocus',
    'organizationSize',
    'registrationNumber',
    'profileUrl',
    'adminNotes',
  ] as const;

  for (const field of optionalFields) {
    const value = record[field];
    if (value !== null && value !== undefined) {
      Object.assign(document, { [field]: value });
    }
  }

  if (record.yearsOfExperience !== null) {
    document.yearsOfExperience = record.yearsOfExperience;
  }

  return document;
}
