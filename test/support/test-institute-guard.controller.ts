import { Controller, Get, UseGuards } from '@nestjs/common';
import { InstituteJwtAuthGuard } from '../../src/institute-auth/guards/institute-jwt-auth.guard.js';

/**
 * Test-only institute route used to prove that the institute guard blocks
 * every route except `me`, `logout` and `change-password` while a password
 * change is pending.
 */
@Controller('institute/test')
export class TestInstituteGuardController {
  @Get()
  @UseGuards(InstituteJwtAuthGuard)
  check(): { ok: true } {
    return { ok: true };
  }

  /**
   * This route deliberately ends with `/institute/auth/me` to prove that the
   * forced-password-change guard matches complete routes, not URL suffixes.
   */
  @Get('institute/auth/me')
  @UseGuards(InstituteJwtAuthGuard)
  suffixed(): { ok: true } {
    return { ok: true };
  }
}
