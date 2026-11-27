import {
  IsInt,
  IsNumber,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';
import { PROGRAM_START_TIME_PATTERN } from '../programs.constants.js';
import { IsProgramStartDate } from './program-start-date.validator.js';

/**
 * Institute-owned program writes. Every server-owned field (slug,
 * shortDescription, currency, source, institute, status, publication and review
 * data) is deliberately absent so the global `forbidNonWhitelisted` pipe
 * rejects any attempt to supply one.
 */
export class CreateProgramDto {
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
  @IsProgramStartDate()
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
}
