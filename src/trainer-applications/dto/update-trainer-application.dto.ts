import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApplicationStatus } from '../../common/constants/status.js';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';

export class UpdateTrainerApplicationDto {
  @IsEnum(ApplicationStatus)
  @IsOptional()
  status?: ApplicationStatus;

  @IsOptional()
  @IsString()
  @StripHtml()
  @MaxLength(2000)
  adminNotes?: string;
}
