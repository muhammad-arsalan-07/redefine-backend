import { IsIn, IsOptional } from 'class-validator';
import { APPLICATION_STATUSES } from '../../common/constants/status.js';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';

export class ListInstituteApplicationsQueryDto extends PaginationQueryDto {
  @IsIn(APPLICATION_STATUSES)
  @IsOptional()
  status?: string;
}
