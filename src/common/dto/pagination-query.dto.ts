import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export enum SortOrder {
  Asc = 'asc',
  Desc = 'desc',
}

export const PAGINATION_SORT_FIELDS = ['createdAt', 'updatedAt'] as const;

export type PaginationSortField = (typeof PAGINATION_SORT_FIELDS)[number];

/**
 * Shared query parameters for admin list endpoints (blueprint section 7.3).
 * Feature-specific DTOs can extend this class to add filters such as
 * `status`.
 */
export class PaginationQueryDto {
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

  @IsIn(PAGINATION_SORT_FIELDS)
  @IsOptional()
  sortBy: PaginationSortField = 'createdAt';

  @IsISO8601()
  @IsOptional()
  from?: string;

  @IsISO8601()
  @IsOptional()
  to?: string;
}
