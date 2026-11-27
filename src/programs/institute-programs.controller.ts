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
import { RATE_LIMITS } from '../common/constants/rate-limits.js';
import { CurrentInstitute } from '../common/decorators/current-institute.decorator.js';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import { ParseIntIdPipe } from '../common/pipes/parse-int-id.pipe.js';
import { InstituteJwtAuthGuard } from '../institute-auth/guards/institute-jwt-auth.guard.js';
import { CreateProgramDto } from './dto/create-program.dto.js';
import { ListProgramsQueryDto } from './dto/list-programs.dto.js';
import { UpdateProgramDto } from './dto/update-program.dto.js';
import { MulterImageExceptionFilter } from './image-upload/multer-image-exception.filter.js';
import { PROGRAM_IMAGE_FIELD, PROGRAM_IMAGE_MAX_UPLOAD_BYTES } from './programs.constants.js';
import { ProgramsService } from './programs.service.js';

/**
 * Institute-owned program management. The institute id always comes from the
 * verified token; no client input can select an owner or change server-owned
 * publication/review fields.
 */
@Controller('institute/programs')
@UseGuards(InstituteJwtAuthGuard)
@Throttle({ admin: RATE_LIMITS.admin })
export class InstituteProgramsController {
  constructor(private readonly programsService: ProgramsService) {}

  @Post()
  create(
    @Body() dto: CreateProgramDto,
    @CurrentInstitute('id') instituteId: string,
  ) {
    return this.programsService.create(dto, instituteId);
  }

  @Get()
  findAll(
    @Query() query: ListProgramsQueryDto,
    @CurrentInstitute('id') instituteId: string,
  ) {
    return this.programsService.findAll(query, instituteId);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntIdPipe) id: string,
    @CurrentInstitute('id') instituteId: string,
  ) {
    return this.programsService.findOne(id, instituteId);
  }

  @Get(':id/image')
  @SkipEnvelope()
  async getImage(
    @Param('id', ParseIntIdPipe) id: string,
    @CurrentInstitute('id') instituteId: string,
    @Res() response: Response,
  ): Promise<void> {
    const image = await this.programsService.getProgramImageForInstitute(
      id,
      instituteId,
    );
    response.setHeader('Content-Type', image.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('ETag', `"${image.sha256}"`);
    response.send(image.data);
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
    @CurrentInstitute('id') instituteId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException({
        message: 'Validation failed',
        error: 'Bad Request',
        details: [{ field: 'image', messages: ['Image file is required'] }],
      });
    }
    return this.programsService.upsertProgramImageForInstitute(
      id,
      instituteId,
      file.buffer,
    );
  }

  @Delete(':id/image')
  removeImage(
    @Param('id', ParseIntIdPipe) id: string,
    @CurrentInstitute('id') instituteId: string,
  ) {
    return this.programsService.removeProgramImageForInstitute(id, instituteId);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntIdPipe) id: string,
    @Body() dto: UpdateProgramDto,
    @CurrentInstitute('id') instituteId: string,
  ) {
    return this.programsService.update(id, dto, instituteId);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntIdPipe) id: string,
    @CurrentInstitute('id') instituteId: string,
  ) {
    return this.programsService.remove(id, instituteId);
  }
}
