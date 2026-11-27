import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RATE_LIMITS } from '../common/constants/rate-limits.js';
import { CreateInstituteApplicationDto } from './dto/create-institute-application.dto.js';
import { InstituteApplicationsService } from './institute-applications.service.js';

@Controller('institute-applications')
export class InstituteApplicationsController {
  constructor(
    private readonly instituteApplicationsService: InstituteApplicationsService,
  ) {}

  @Post()
  @Throttle({ form: RATE_LIMITS.form })
  create(@Body() dto: CreateInstituteApplicationDto) {
    return this.instituteApplicationsService.create(dto);
  }
}
