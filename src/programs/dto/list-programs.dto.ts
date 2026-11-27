import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { PROGRAM_STATUSES } from '../programs.constants.js';

/** Institute's own-program list: pagination, status filter and title search. */
export class ListProgramsQueryDto extends PaginationQueryDto {
  @IsIn(PROGRAM_STATUSES)
  @IsOptional()
  status?: string;
}
