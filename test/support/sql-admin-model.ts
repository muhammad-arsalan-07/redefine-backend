import type { Admin } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * E2E fixture adapter that seeds the SQL `admins` table using the shared
 * fixture setup shape.
 */
export const SQL_ADMIN_MODEL = Symbol('SQL_ADMIN_MODEL');

export interface SqlAdminTestCreateData {
  email: string;
  name: string;
  passwordHash: string;
  isActive?: boolean;
}

export class SqlAdminTestModel {
  constructor(private readonly prisma: PrismaService) {}

  async deleteMany(_where?: unknown): Promise<number> {
    return (await this.prisma.admin.deleteMany()).count;
  }

  create(data: SqlAdminTestCreateData): Promise<Admin> {
    return this.prisma.admin.create({ data });
  }

  findOne(where: { email: string }): Promise<Admin | null> {
    return this.prisma.admin.findUnique({ where: { email: where.email } });
  }
}
