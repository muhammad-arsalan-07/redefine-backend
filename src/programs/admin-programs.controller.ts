import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RATE_LIMITS } from '../common/constants/rate-limits.js';
import {
  CurrentAdmin,
  type CurrentAdminUser,
} from '../common/decorators/current-admin.decorator.js';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import { ParseIntIdPipe } from '../common/pipes/parse-int-id.pipe.js';
import { CreateAdminProgramDto } from './dto/create-admin-program.dto.js';
import { ListAdminProgramsQueryDto } from './dto/list-admin-programs-query.dto.js';
import { PublishProgramDto } from './dto/publish-program.dto.js';
import { ReviewProgramDto } from './dto/review-program.dto.js';
import { UpdateAdminProgramDto } from './dto/update-admin-program.dto.js';
import { MulterImageExceptionFilter } from './image-upload/multer-image-exception.filter.js';
import { PROGRAM_IMAGE_FIELD, PROGRAM_IMAGE_MAX_UPLOAD_BYTES } from './programs.constants.js';
import { ProgramsService } from './programs.service.js';

/** Admin-owned program management. Ownership, source and review audit data stay server-controlled. */
@Controller('admin/programs')
@UseGuards(JwtAuthGuard)
@Throttle({ admin: RATE_LIMITS.admin })
export class AdminProgramsController {
  constructor(private readonly programsService: ProgramsService) {}

  @Get()
  findAll(@Query() query: ListAdminProgramsQueryDto) {
    return this.programsService.adminFindAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntIdPipe) id: string) {
    return this.programsService.adminFindById(id);
  }

  @Get(':id/image')
  @SkipEnvelope()
  async getImage(
    @Param('id', ParseIntIdPipe) id: string,
    @Res() response: Response,
  ): Promise<void> {
    const image = await this.programsService.getProgramImageForAdmin(id);
    response.setHeader('Content-Type', image.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('ETag', `"${image.sha256}"`);
    response.send(image.data);
  }

  @Post()
  create(@Body() dto: CreateAdminProgramDto) {
    return this.programsService.adminCreate(dto);
  }

  @Put(':id/image')
  @Throttle({ upload: RATE_LIMITS.upload })
  @UseFilters(MulterImageExceptionFilter)
  @UseInterceptors(
    FileInterceptor(PROGRAM_IMAGE_FIELD, {
      storage: memoryStorage(),
      limits: { fileSize: PROGRAM_IMAGE_MAX_UPLOAD_BYTES },
    }),
  )
  uploadImage(
    @Param('id', ParseIntIdPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException({
        message: 'Validation failed',
        error: 'Bad Request',
        details: [{ field: 'image', messages: ['Image file is required'] }],
      });
    }
    return this.programsService.upsertProgramImageForAdmin(id, file.buffer);
  }

  @Delete(':id/image')
  removeImage(@Param('id', ParseIntIdPipe) id: string) {
    return this.programsService.removeProgramImageForAdmin(id);
  }

  @Patch(':id/review')
  review(
    @Param('id', ParseIntIdPipe) id: string,
    @Body() dto: ReviewProgramDto,
    @CurrentAdmin() admin: CurrentAdminUser,
  ) {
    return this.programsService.adminReview(id, dto, admin.id);
  }

  @Patch(':id/publish')
  publish(
    @Param('id', ParseIntIdPipe) id: string,
    @Body() dto: PublishProgramDto,
  ) {
    return this.programsService.adminPublish(id, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntIdPipe) id: string,
    @Body() dto: UpdateAdminProgramDto,
  ) {
    return this.programsService.adminUpdate(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntIdPipe) id: string) {
    return this.programsService.adminRemove(id);
  }
}
