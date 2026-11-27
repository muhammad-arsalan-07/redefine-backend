import {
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
import { IsProgramStartDate } from './program-start-date.validator.js';

/** Same whitelist as creation, with every field optional for PATCH. */
export class UpdateProgramDto {
  @IsOptional()
  @IsString()
  @StripHtml()
  @Length(2, 150)
  title?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @StripHtml()
  @Length(30, 2000)
  description?: string;

  @IsOptional()
  @IsString()
  @IsProgramStartDate()
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(PROGRAM_START_TIME_PATTERN)
  startTime?: string;

  @IsOptional()
  @IsString()
  locationId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  totalSeats?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  totalDays?: number;

  @IsOptional()
  @IsNumber({ allowInfinity: false, allowNaN: false })
  @Min(0)
  @Max(10000000)
  price?: number;
}
