import { Injectable } from '@nestjs/common';
import {
  ApplicationStatus,
  ContactMessageStatus,
} from '../../common/constants/status.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProgramStatus } from '../../programs/programs.constants.js';

const RECENT_LIMIT = 5;

export interface ApplicationStatusCounts {
  total: number;
  pending: number;
  contacted: number;
  approved: number;
  rejected: number;
}

export interface ContactMessageStatusCounts {
  total: number;
  new: number;
  handled: number;
}

export interface ProgramStatusCounts {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

export interface RecentTrainerApplication {
  id: string;
  fullName: string;
  status: string;
  createdAt?: Date;
}

export interface RecentInstituteApplication {
  id: string;
  companyName: string;
  status: string;
  createdAt?: Date;
}

export interface RecentContactMessage {
  id: string;
  name: string;
  subject: string;
  status: string;
  createdAt?: Date;
}

export interface DashboardStats {
  trainerApplications: ApplicationStatusCounts;
  instituteApplications: ApplicationStatusCounts;
  contactMessages: ContactMessageStatusCounts;
  programs: ProgramStatusCounts;
  recent: {
    trainerApplications: RecentTrainerApplication[];
    instituteApplications: RecentInstituteApplication[];
    contactMessages: RecentContactMessage[];
  };
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(): Promise<DashboardStats> {
    const [
      trainerApplications,
      instituteApplications,
      contactMessages,
      programs,
      recent,
    ] = await Promise.all([
      this.countTrainerStatuses(),
      this.countInstituteStatuses(),
      this.countContactStatuses(),
      this.countProgramStatuses(),
      this.findRecent(),
    ]);

    return {
      trainerApplications,
      instituteApplications,
      contactMessages,
      programs,
      recent,
    };
  }

  private async countTrainerStatuses(): Promise<ApplicationStatusCounts> {
    const grouped = await this.prisma.trainerApplication.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const counts = new Map(
      grouped.map((entry) => [entry.status, entry._count._all]),
    );
    const total = grouped.reduce((sum, entry) => sum + entry._count._all, 0);

    return {
      total,
      pending: counts.get(ApplicationStatus.Pending) ?? 0,
      contacted: counts.get(ApplicationStatus.Contacted) ?? 0,
      approved: counts.get(ApplicationStatus.Approved) ?? 0,
      rejected: counts.get(ApplicationStatus.Rejected) ?? 0,
    };
  }

  private async countInstituteStatuses(): Promise<ApplicationStatusCounts> {
    const grouped = await this.prisma.instituteApplication.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const counts = new Map(
      grouped.map((entry) => [entry.status, entry._count._all]),
    );
    const total = grouped.reduce((sum, entry) => sum + entry._count._all, 0);

    return {
      total,
      pending: counts.get(ApplicationStatus.Pending) ?? 0,
      contacted: counts.get(ApplicationStatus.Contacted) ?? 0,
      approved: counts.get(ApplicationStatus.Approved) ?? 0,
      rejected: counts.get(ApplicationStatus.Rejected) ?? 0,
    };
  }

  private async countContactStatuses(): Promise<ContactMessageStatusCounts> {
    const grouped = await this.prisma.contactMessage.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const counts = new Map(
      grouped.map((entry) => [entry.status, entry._count._all]),
    );
    const total = grouped.reduce((sum, entry) => sum + entry._count._all, 0);

    return {
      total,
      new: counts.get(ContactMessageStatus.New) ?? 0,
      handled: counts.get(ContactMessageStatus.Handled) ?? 0,
    };
  }

  private async countProgramStatuses(): Promise<ProgramStatusCounts> {
    const grouped = await this.prisma.program.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const counts = new Map(
      grouped.map((entry) => [entry.status, entry._count._all]),
    );
    const total = grouped.reduce((sum, entry) => sum + entry._count._all, 0);

    return {
      total,
      pending: counts.get(ProgramStatus.Pending) ?? 0,
      approved: counts.get(ProgramStatus.Approved) ?? 0,
      rejected: counts.get(ProgramStatus.Rejected) ?? 0,
    };
  }

  private async findRecent(): Promise<DashboardStats['recent']> {
    const [trainerApplications, instituteApplications, contactMessages] =
      await Promise.all([
        this.prisma.trainerApplication.findMany({
          select: { id: true, fullName: true, status: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: RECENT_LIMIT,
        }),
        this.prisma.instituteApplication.findMany({
          select: { id: true, companyName: true, status: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: RECENT_LIMIT,
        }),
        this.prisma.contactMessage.findMany({
          select: {
            id: true,
            name: true,
            subject: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: RECENT_LIMIT,
        }),
      ]);

    return {
      trainerApplications: trainerApplications.map((item) => ({
        id: String(item.id),
        fullName: item.fullName ?? '',
        status: item.status,
        createdAt: item.createdAt,
      })),
      instituteApplications: instituteApplications.map((item) => ({
        id: String(item.id),
        companyName: item.companyName,
        status: item.status,
        createdAt: item.createdAt,
      })),
      contactMessages: contactMessages.map((item) => ({
        id: String(item.id),
        name: item.name,
        subject: item.subject,
        status: item.status,
        createdAt: item.createdAt,
      })),
    };
  }
}
