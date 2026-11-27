import { Injectable } from '@nestjs/common';
import type { Admin as AdminRecord } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  LOCKOUT_DURATION_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from './admins.constants.js';

function parseAdminId(id: string): number | null {
  if (!/^\d+$/.test(id)) {
    return null;
  }

  const parsed = Number(id);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

@Injectable()
export class AdminsService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmailWithPassword(email: string): Promise<AdminRecord | null> {
    return this.prisma.admin.findFirst({
      where: { email: email.trim().toLowerCase() },
    });
  }

  findById(id: string): Promise<AdminRecord | null> {
    const adminId = parseAdminId(id);
    return adminId === null
      ? Promise.resolve(null)
      : this.prisma.admin.findUnique({ where: { id: adminId } });
  }

  findByIdWithPassword(id: string): Promise<AdminRecord | null> {
    return this.findById(id);
  }

  /** Atomic counter increment; the lock is set by a guarded atomic update. */
  async recordFailedLogin(admin: AdminRecord, now = new Date()): Promise<void> {
    const updated = await this.prisma.admin.update({
      where: { id: admin.id },
      data: { failedLoginAttempts: { increment: 1 } },
      select: { failedLoginAttempts: true },
    });

    if (updated.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      await this.prisma.admin.updateMany({
        where: {
          id: admin.id,
          failedLoginAttempts: { gte: MAX_FAILED_LOGIN_ATTEMPTS },
          lockUntil: null,
        },
        data: { lockUntil: new Date(now.getTime() + LOCKOUT_DURATION_MS) },
      });
    }
  }

  async clearExpiredLock(
    admin: AdminRecord,
    _now = new Date(),
  ): Promise<AdminRecord> {
    return this.prisma.admin.update({
      where: { id: admin.id },
      data: { failedLoginAttempts: 0, lockUntil: null },
    });
  }

  async recordSuccessfulLogin(
    admin: AdminRecord,
    now = new Date(),
  ): Promise<AdminRecord> {
    return this.prisma.admin.update({
      where: { id: admin.id },
      data: {
        failedLoginAttempts: 0,
        lockUntil: null,
        lastLoginAt: now,
      },
    });
  }

  async changePassword(
    admin: AdminRecord,
    passwordHash: string,
  ): Promise<AdminRecord> {
    return this.prisma.admin.update({
      where: { id: admin.id },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
  }
}
