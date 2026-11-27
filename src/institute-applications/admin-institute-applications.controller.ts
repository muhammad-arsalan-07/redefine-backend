import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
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
import { ListInstituteApplicationsQueryDto } from './dto/list-institute-applications.dto.js';
import { UpdateInstituteAccountDto } from './dto/update-institute-account.dto.js';
import { UpdateInstituteApplicationDto } from './dto/update-institute-application.dto.js';
import { InstituteApplicationsService } from './institute-applications.service.js';

@Controller('admin/institute-applications')
@UseGuards(JwtAuthGuard)
@Throttle({ admin: RATE_LIMITS.admin })
export class AdminInstituteApplicationsController {
  constructor(
    private readonly instituteApplicationsService: InstituteApplicationsService,
  ) {}

  @Get()
  findAll(@Query() query: ListInstituteApplicationsQueryDto) {
    return this.instituteApplicationsService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntIdPipe) id: string) {
    return this.instituteApplicationsService.findById(id);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntIdPipe) id: string,
    @Body() dto: UpdateInstituteApplicationDto,
    @CurrentAdmin() admin: CurrentAdminUser,
  ) {
    if (
      !dto.status &&
      dto.adminNotes === undefined &&
      dto.reviewNote === undefined
    ) {
      throw new UnprocessableEntityException(
        'Provide at least one of status, adminNotes or reviewNote',
      );
    }

    return this.instituteApplicationsService.update(id, dto, admin.id);
  }

  @Patch(':id/account')
  setAccountActive(
    @Param('id', ParseIntIdPipe) id: string,
    @Body() dto: UpdateInstituteAccountDto,
  ) {
    return this.instituteApplicationsService.setAccountActive(
      id,
      dto.isActive,
    );
  }

  @Post(':id/temporary-password')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  issueTemporaryPassword(@Param('id', ParseIntIdPipe) id: string) {
    return this.instituteApplicationsService.issueTemporaryPassword(id);
  }
}
