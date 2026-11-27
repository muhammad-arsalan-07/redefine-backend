import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { RATE_LIMITS } from '../common/constants/rate-limits.js';
import {
  CurrentAdmin,
  type CurrentAdminUser,
} from '../common/decorators/current-admin.decorator.js';
import { clearAuthCookie, setAuthCookie } from './auth-cookie.js';
import { AuthService, type AdminSummary } from './auth.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ login: RATE_LIMITS.login })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ admin: AdminSummary }> {
    const { admin, token } = await this.authService.login(dto);
    setAuthCookie(response, token, this.configService);
    return { admin };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) response: Response): { loggedOut: true } {
    clearAuthCookie(response, this.configService);
    return { loggedOut: true };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentAdmin() admin: CurrentAdminUser): {
    admin: {
      id: string;
      name: string;
      email: string;
      lastLoginAt?: Date;
    };
  } {
    return {
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        lastLoginAt: admin.lastLoginAt,
      },
    };
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @Throttle({ admin: RATE_LIMITS.admin })
  async changePassword(
    @CurrentAdmin() admin: CurrentAdminUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ changed: true }> {
    const token = await this.authService.changePassword(admin.id, dto);
    setAuthCookie(response, token, this.configService);
    return { changed: true };
  }
}
