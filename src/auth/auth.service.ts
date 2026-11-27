import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { AdminsService } from '../admin/admins.service.js';
import type { Admin as AdminRecord } from '../generated/prisma/client.js';
import {
  DEFAULT_JWT_EXPIRES_IN,
  DUMMY_PASSWORD_HASH,
  GENERIC_LOGIN_ERROR,
  JWT_ALGORITHM,
  LOCKED_LOGIN_ERROR,
} from './auth.constants.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import {
  hashPassword,
  isStrongPassword,
  verifyPassword,
} from './password-policy.js';

export interface AdminSummary {
  id: string;
  name: string;
  email: string;
}

export interface LoginResult {
  admin: AdminSummary;
  token: string;
}

function toAdminSummary(admin: AdminRecord): AdminSummary {
  return {
    id: String(admin.id),
    name: admin.name,
    email: admin.email,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly adminsService: AdminsService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(dto: LoginDto): Promise<LoginResult> {
    const now = new Date();
    let admin = await this.adminsService.findByEmailWithPassword(dto.email);

    if (!admin) {
      await verifyPassword(DUMMY_PASSWORD_HASH, dto.password);
      throw new UnauthorizedException(GENERIC_LOGIN_ERROR);
    }

    if (admin.lockUntil && admin.lockUntil.getTime() > now.getTime()) {
      throw new UnauthorizedException(LOCKED_LOGIN_ERROR);
    }

    if (admin.lockUntil) {
      admin = await this.adminsService.clearExpiredLock(admin, now);
    }

    const passwordMatches = await verifyPassword(
      admin.passwordHash,
      dto.password,
    );

    if (!passwordMatches) {
      await this.adminsService.recordFailedLogin(admin, now);
      throw new UnauthorizedException(GENERIC_LOGIN_ERROR);
    }

    if (!admin.isActive) {
      throw new UnauthorizedException(GENERIC_LOGIN_ERROR);
    }

    const updated = await this.adminsService.recordSuccessfulLogin(admin, now);
    const token = await this.signToken(updated);

    return { admin: toAdminSummary(updated), token };
  }

  async changePassword(
    adminId: string,
    dto: ChangePasswordDto,
  ): Promise<string> {
    const admin = await this.adminsService.findByIdWithPassword(adminId);

    if (!admin) {
      throw new UnauthorizedException();
    }

    const currentPasswordMatches = await verifyPassword(
      admin.passwordHash,
      dto.currentPassword,
    );

    if (!currentPasswordMatches) {
      throw new BadRequestException('Current password is incorrect');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'New password must be different from the current password',
      );
    }

    if (!isStrongPassword(dto.newPassword)) {
      throw new UnprocessableEntityException(
        'New password does not meet the password policy',
      );
    }

    const passwordHash = await hashPassword(dto.newPassword);
    const updatedAdmin = await this.adminsService.changePassword(
      admin,
      passwordHash,
    );

    return this.signToken(updatedAdmin);
  }

  private signToken(admin: AdminRecord): Promise<string> {
    return this.jwtService.signAsync(
      { sub: String(admin.id), tv: admin.tokenVersion },
      {
        algorithm: JWT_ALGORITHM,
        expiresIn: (this.configService.get<string>('jwt.expiresIn') ??
          DEFAULT_JWT_EXPIRES_IN) as JwtSignOptions['expiresIn'],
      },
    );
  }
}
