import {
  ApplicationStatus,
  ContactMessageStatus,
} from '../../common/constants/status.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { ProgramStatus } from '../../programs/programs.constants.js';
import { DashboardService } from './dashboard.service.js';

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

describe('DashboardService', () => {
  it('uses SQL groupBy/count queries and bounded, explicit recent selects', async () => {
    const createdAt = new Date('2026-01-06T00:00:00.000Z');

    const trainerGroupBy = vi.fn().mockResolvedValue([
      { status: ApplicationStatus.Pending, _count: { _all: 3 } },
      { status: ApplicationStatus.Rejected, _count: { _all: 1 } },
    ]);
    const instituteGroupBy = vi.fn().mockResolvedValue([]);
    const contactGroupBy = vi.fn().mockResolvedValue([
      { status: ContactMessageStatus.New, _count: { _all: 2 } },
    ]);
    const programGroupBy = vi.fn().mockResolvedValue([
      { status: ProgramStatus.Approved, _count: { _all: 4 } },
    ]);

    const trainerFindMany = vi.fn().mockResolvedValue([
      { id: 6, fullName: 'Trainer 6', status: 'rejected', createdAt },
    ]);
    const instituteFindMany = vi.fn().mockResolvedValue([]);
    const contactFindMany = vi.fn().mockResolvedValue([]);

    const prisma = {
      trainerApplication: {
        groupBy: trainerGroupBy,
        findMany: trainerFindMany,
      },
      instituteApplication: {
        groupBy: instituteGroupBy,
        findMany: instituteFindMany,
      },
      contactMessage: {
        groupBy: contactGroupBy,
        findMany: contactFindMany,
      },
      program: { groupBy: programGroupBy },
    } as unknown as PrismaService;

    const stats = await new DashboardService(prisma).getStats();

    for (const groupBy of [
      trainerGroupBy,
      instituteGroupBy,
      contactGroupBy,
      programGroupBy,
    ]) {
      expect(groupBy).toHaveBeenCalledWith({
        by: ['status'],
        _count: { _all: true },
      });
    }

    expect(trainerFindMany).toHaveBeenCalledWith({
      select: { id: true, fullName: true, status: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    expect(instituteFindMany).toHaveBeenCalledWith({
      select: { id: true, companyName: true, status: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    expect(contactFindMany).toHaveBeenCalledWith({
      select: {
        id: true,
        name: true,
        subject: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    expect(stats).toEqual({
      trainerApplications: {
        total: 4,
        pending: 3,
        contacted: 0,
        approved: 0,
        rejected: 1,
      },
      instituteApplications: {
        total: 0,
        pending: 0,
        contacted: 0,
        approved: 0,
        rejected: 0,
      },
      contactMessages: { total: 2, new: 2, handled: 0 },
      programs: { total: 4, pending: 0, approved: 4, rejected: 0 },
      recent: {
        trainerApplications: [
          { id: '6', fullName: 'Trainer 6', status: 'rejected', createdAt },
        ],
        instituteApplications: [],
        contactMessages: [],
      },
    });
  });

  it('starts all count and recent queries in parallel', async () => {
    const started: string[] = [];
    const pending: Array<() => void> = [];

    function parallelCall<T>(label: string, value: T): () => Promise<T> {
      const result = deferred<T>();
      pending.push(() => result.resolve(value));
      return () => {
        started.push(label);
        return result.promise;
      };
    }

    const prisma = {
      trainerApplication: {
        groupBy: vi.fn(parallelCall('trainer-count', [])),
        findMany: vi.fn(parallelCall('trainer-recent', [])),
      },
      instituteApplication: {
        groupBy: vi.fn(parallelCall('institute-count', [])),
        findMany: vi.fn(parallelCall('institute-recent', [])),
      },
      contactMessage: {
        groupBy: vi.fn(parallelCall('contact-count', [])),
        findMany: vi.fn(parallelCall('contact-recent', [])),
      },
      program: {
        groupBy: vi.fn(parallelCall('program-count', [])),
      },
    } as unknown as PrismaService;

    const statsPromise = new DashboardService(prisma).getStats();

    expect(started.sort()).toEqual([
      'contact-count',
      'contact-recent',
      'institute-count',
      'institute-recent',
      'program-count',
      'trainer-count',
      'trainer-recent',
    ]);

    for (const resolve of pending) {
      resolve();
    }
    await expect(statsPromise).resolves.toBeDefined();
  });
});
