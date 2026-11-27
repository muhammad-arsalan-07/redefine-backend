import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';
import { PROGRAM_START_TIME_PATTERN } from '../programs.constants.js';
import { IsProgramDate } from './program-date.validator.js';

/**
 * Admin-created program content. Server-owned review/ownership fields are
 * deliberately absent, so the global whitelist rejects attempts to supply them.
 * Only publication is optional here because admin programs are published by
 * default.
 */
export class CreateAdminProgramDto {
  @IsString()
  @StripHtml()
  @Length(2, 150)
  title!: string;

  @IsString()
  categoryId!: string;

  @IsString()
  @StripHtml()
  @Length(30, 2000)
  description!: string;

  @IsString()
  @IsProgramDate()
  startDate!: string;

  @IsString()
  @Matches(PROGRAM_START_TIME_PATTERN)
  startTime!: string;

  @IsString()
  locationId!: string;

  @IsInt()
  @Min(1)
  @Max(10000)
  totalSeats!: number;

  @IsInt()
  @Min(1)
  @Max(365)
  totalDays!: number;

  @IsNumber({ allowInfinity: false, allowNaN: false })
  @Min(0)
  @Max(10000000)
  price!: number;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
