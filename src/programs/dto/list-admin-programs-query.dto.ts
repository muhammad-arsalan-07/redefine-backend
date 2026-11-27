import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { SortOrder } from '../../common/dto/pagination-query.dto.js';
import { PROGRAM_SOURCES, PROGRAM_STATUSES } from '../programs.constants.js';

export const ADMIN_PROGRAM_SORT_FIELDS = ['createdAt', 'startDate'] as const;

export type AdminProgramSortField = (typeof ADMIN_PROGRAM_SORT_FIELDS)[number];

/**
 * Admin list query. This mirrors the shared pagination DTO but narrows `sortBy`
 * to the fields indexed for programs; extending the shared DTO would keep its
 * `createdAt`/`updatedAt` validator and make `startDate` unreachable.
 */
export class ListAdminProgramsQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  @IsOptional()
  limit: number = 10;

  @IsString()
  @MaxLength(100)
  @IsOptional()
  search?: string;

  @IsEnum(SortOrder)
  @IsOptional()
  order: SortOrder = SortOrder.Desc;

  @IsIn(ADMIN_PROGRAM_SORT_FIELDS)
  @IsOptional()
  sortBy: AdminProgramSortField = 'createdAt';

  @IsIn(PROGRAM_STATUSES)
  @IsOptional()
  status?: string;

  @IsIn(PROGRAM_SOURCES)
  @IsOptional()
  source?: string;

  /** SQL institute ids are serialized as strings on the wire. */
  @Matches(/^\d{1,10}$/)
  @IsOptional()
  institute?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsOptional()
  location?: string;
}
