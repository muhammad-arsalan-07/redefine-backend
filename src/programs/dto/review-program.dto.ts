import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';
import { ProgramStatus } from '../programs.constants.js';

const REVIEW_STATUSES = [ProgramStatus.Approved, ProgramStatus.Rejected];

/** Admin review decision for an institute-owned program. */
export class ReviewProgramDto {
  @IsIn(REVIEW_STATUSES)
  status!: ProgramStatus;

  @IsOptional()
  @IsString()
  @StripHtml()
  @Length(0, 1000)
  reviewNote?: string;

  /** Approvals publish by default; an explicit false keeps the program hidden. */
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
