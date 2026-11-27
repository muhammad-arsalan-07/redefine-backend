import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RATE_LIMITS } from '../common/constants/rate-limits.js';
import {
  CurrentAdmin,
  type CurrentAdminUser,
} from '../common/decorators/current-admin.decorator.js';
import { ParseIntIdPipe } from '../common/pipes/parse-int-id.pipe.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ListTrainerApplicationsQueryDto } from './dto/list-trainer-applications.dto.js';
import { UpdateTrainerApplicationDto } from './dto/update-trainer-application.dto.js';
import { TrainerApplicationsService } from './trainer-applications.service.js';

@Controller('admin/trainer-applications')
@UseGuards(JwtAuthGuard)
@Throttle({ admin: RATE_LIMITS.admin })
export class AdminTrainerApplicationsController {
  constructor(
    private readonly trainerApplicationsService: TrainerApplicationsService,
  ) {}

  @Get()
  findAll(@Query() query: ListTrainerApplicationsQueryDto) {
    return this.trainerApplicationsService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntIdPipe) id: string) {
    return this.trainerApplicationsService.findById(id);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntIdPipe) id: string,
    @Body() dto: UpdateTrainerApplicationDto,
    @CurrentAdmin() admin: CurrentAdminUser,
  ) {
    if (!dto.status && dto.adminNotes === undefined) {
      throw new UnprocessableEntityException(
        'Provide at least one of status or adminNotes',
      );
    }

    return this.trainerApplicationsService.update(id, dto, admin.id);
  }
}
