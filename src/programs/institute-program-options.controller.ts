import { Controller, Get, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RATE_LIMITS } from '../common/constants/rate-limits.js';
import { InstituteJwtAuthGuard } from '../institute-auth/guards/institute-jwt-auth.guard.js';
import { ProgramReferencesService } from './program-references.service.js';

/** Read-only program reference options for institute forms. */
@Controller('institute/program-options')
@UseGuards(InstituteJwtAuthGuard)
@Throttle({ admin: RATE_LIMITS.admin })
export class InstituteProgramOptionsController {
  constructor(private readonly programReferencesService: ProgramReferencesService) {}

  @Get()
  async findAll() {
    const [categories, locations] = await Promise.all([
      this.programReferencesService.findAllCategories(),
      this.programReferencesService.findAllLocations(),
    ]);
    return { categories, locations };
  }
}
