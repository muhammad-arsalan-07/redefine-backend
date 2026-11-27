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
  CurrentInstitute,
  type CurrentInstituteUser,
} from '../common/decorators/current-institute.decorator.js';
import { clearInstituteAuthCookie, setInstituteAuthCookie } from './institute-auth-cookie.js';
import {
  InstituteAuthService,
  type InstituteProfile,
} from './institute-auth.service.js';
import { InstituteChangePasswordDto } from './dto/institute-change-password.dto.js';
import { InstituteLoginDto } from './dto/institute-login.dto.js';
import { InstituteJwtAuthGuard } from './guards/institute-jwt-auth.guard.js';

@Controller('institute/auth')
export class InstituteAuthController {
  constructor(
    private readonly instituteAuthService: InstituteAuthService,
    private readonly configService: ConfigService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ login: RATE_LIMITS.login })
  async login(
    @Body() dto: InstituteLoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ institute: InstituteProfile }> {
    const { institute, token } = await this.instituteAuthService.login(dto);

    setInstituteAuthCookie(response, token, this.configService);

    return { institute };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(InstituteJwtAuthGuard)
  logout(@Res({ passthrough: true }) response: Response): { loggedOut: true } {
    clearInstituteAuthCookie(response, this.configService);

    return { loggedOut: true };
  }

  @Get('me')
  @UseGuards(InstituteJwtAuthGuard)
  me(@CurrentInstitute() institute: CurrentInstituteUser): {
    institute: InstituteProfile;
  } {
    return {
      institute: {
        id: institute.id,
        companyName: institute.companyName,
        email: institute.email,
        status: institute.status,
        mustChangePassword: institute.mustChangePassword,
      },
    };
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(InstituteJwtAuthGuard)
  async changePassword(
    @CurrentInstitute() institute: CurrentInstituteUser,
    @Body() dto: InstituteChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ changed: true }> {
    const token = await this.instituteAuthService.changePassword(
      institute.id,
      dto,
    );

    setInstituteAuthCookie(response, token, this.configService);

    return { changed: true };
  }
}
