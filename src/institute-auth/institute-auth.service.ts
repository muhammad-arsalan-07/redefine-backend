import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import type { InstituteApplication as SqlInstituteApplication } from '../generated/prisma/client.js';
import { ApplicationStatus } from '../common/constants/status.js';
import { hashPassword, verifyPassword } from '../auth/password-policy.js';
import { InstituteApplicationsService } from '../institute-applications/institute-applications.service.js';
import type { InstituteChangePasswordDto } from './dto/institute-change-password.dto.js';
import type { InstituteLoginDto } from './dto/institute-login.dto.js';
import {
  DEFAULT_INSTITUTE_JWT_EXPIRES_IN,
  DUMMY_PASSWORD_HASH,
  GENERIC_INSTITUTE_LOGIN_ERROR,
  INSTITUTE_JWT_ALGORITHM,
  INSTITUTE_JWT_SERVICE,
  INSTITUTE_ROLE,
  LOCKED_INSTITUTE_LOGIN_ERROR,
  NOT_APPROVED_ERROR,
  PENDING_APPROVAL_ERROR,
  SUSPENDED_ERROR,
} from './institute-auth.constants.js';

export interface InstituteProfile {
  id: string;
  companyName: string;
  email: string;
  status: ApplicationStatus;
  mustChangePassword: boolean;
}

export interface InstituteLoginResult {
  institute: InstituteProfile;
  token: string;
}

function toInstituteProfile(
  institute: SqlInstituteApplication,
): InstituteProfile {
  return {
    id: String(institute.id),
    companyName: institute.companyName,
    email: institute.email,
    status: institute.status as ApplicationStatus,
    mustChangePassword: institute.mustChangePassword === true,
  };
}

@Injectable()
export class InstituteAuthService {
  constructor(
    private readonly instituteApplicationsService: InstituteApplicationsService,
    @Inject(INSTITUTE_JWT_SERVICE) private readonly jwtService: JwtService,
  ) {}

  async login(dto: InstituteLoginDto): Promise<InstituteLoginResult> {
    const now = new Date();
    const institute =
      await this.instituteApplicationsService.findByEmailWithPassword(
        dto.email,
      );

    if (!institute) {
      await verifyPassword(DUMMY_PASSWORD_HASH, dto.password);
      throw new UnauthorizedException(GENERIC_INSTITUTE_LOGIN_ERROR);
    }

    if (institute.lockUntil && institute.lockUntil.getTime() > now.getTime()) {
      throw new UnauthorizedException(LOCKED_INSTITUTE_LOGIN_ERROR);
    }

    if (institute.lockUntil) {
      await this.instituteApplicationsService.clearExpiredLoginLock(
        institute.id,
      );
    }

    if (!institute.passwordHash) {
      await verifyPassword(DUMMY_PASSWORD_HASH, dto.password);
      throw new UnauthorizedException(GENERIC_INSTITUTE_LOGIN_ERROR);
    }

    const passwordMatches = await verifyPassword(
      institute.passwordHash,
      dto.password,
    );

    if (!passwordMatches) {
      await this.instituteApplicationsService.recordFailedLogin(
        institute.id,
        now,
      );
      throw new UnauthorizedException(GENERIC_INSTITUTE_LOGIN_ERROR);
    }

    // Status is checked only after the password is verified so an arbitrary
    // caller cannot enumerate pending or rejected institutes.
    if (!institute.isActive) {
      throw new ForbiddenException(SUSPENDED_ERROR);
    }

    if (institute.status !== ApplicationStatus.Approved) {
      if (institute.status === ApplicationStatus.Rejected) {
        throw new ForbiddenException(NOT_APPROVED_ERROR);
      }

      throw new ForbiddenException(PENDING_APPROVAL_ERROR);
    }

    const activeInstitute =
      await this.instituteApplicationsService.recordSuccessfulLogin(
        institute.id,
        now,
      );

    return {
      institute: toInstituteProfile(activeInstitute),
      token: await this.signToken(activeInstitute),
    };
  }

  async changePassword(
    instituteId: string,
    dto: InstituteChangePasswordDto,
  ): Promise<string> {
    const institute =
      await this.instituteApplicationsService.findByIdWithPassword(
        instituteId,
      );

    if (!institute.passwordHash) {
      throw new UnauthorizedException();
    }

    const currentPasswordMatches = await verifyPassword(
      institute.passwordHash,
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

    const passwordHash = await hashPassword(dto.newPassword);
    const updatedInstitute =
      await this.instituteApplicationsService.changePassword(
        institute.id,
        passwordHash,
      );

    return this.signToken(updatedInstitute);
  }

  private signToken(institute: SqlInstituteApplication): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: String(institute.id),
        tv: institute.tokenVersion,
        role: INSTITUTE_ROLE,
      },
      {
        algorithm: INSTITUTE_JWT_ALGORITHM,
        expiresIn: DEFAULT_INSTITUTE_JWT_EXPIRES_IN as JwtSignOptions['expiresIn'],
      },
    );
  }
}
