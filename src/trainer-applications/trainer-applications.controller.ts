import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RATE_LIMITS } from '../common/constants/rate-limits.js';
import { CreateTrainerApplicationDto } from './dto/create-trainer-application.dto.js';
import { TrainerApplicationsService } from './trainer-applications.service.js';

@Controller('trainer-applications')
export class TrainerApplicationsController {
  constructor(
    private readonly trainerApplicationsService: TrainerApplicationsService,
  ) {}

  @Post()
  @Throttle({ form: RATE_LIMITS.form })
  create(@Body() dto: CreateTrainerApplicationDto) {
    return this.trainerApplicationsService.create(dto);
  }
}
