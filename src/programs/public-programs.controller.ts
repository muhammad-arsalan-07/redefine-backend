import { Controller, Get, Header, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import { ListPublicProgramsQueryDto } from './dto/list-public-programs-query.dto.js';
import { ProgramsService } from './programs.service.js';

/**
 * Public, unauthenticated read surface. Visibility is enforced in the service
 * against live program and institute state; no client-side flag is trusted.
 */
@Controller('programs')
export class PublicProgramsController {
  constructor(private readonly programsService: ProgramsService) {}

  @Get()
  @Header(
    'Cache-Control',
    'public, s-maxage=60, stale-while-revalidate=300',
  )
  findAll(@Query() query: ListPublicProgramsQueryDto) {
    return this.programsService.publicFindAll(query);
  }

  @Get('filter-options')
  @Header(
    'Cache-Control',
    'public, s-maxage=60, stale-while-revalidate=300',
  )
  filterOptions() {
    return this.programsService.publicFilterOptions();
  }

  @Get(':slug/image')
  @SkipEnvelope()
  async getImage(
    @Param('slug') slug: string,
    @Res() response: Response,
  ): Promise<void> {
    const image = await this.programsService.getPublicProgramImageBySlug(slug);
    response.setHeader('Content-Type', image.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('ETag', `"${image.sha256}"`);
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    response.send(image.data);
  }

  @Get(':slug')
  @Header(
    'Cache-Control',
    'public, s-maxage=60, stale-while-revalidate=300',
  )
  findOne(@Param('slug') slug: string) {
    return this.programsService.publicFindBySlug(slug);
  }
}
