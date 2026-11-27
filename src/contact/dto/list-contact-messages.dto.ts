import { IsIn, IsOptional } from 'class-validator';
import { CONTACT_MESSAGE_STATUSES } from '../../common/constants/status.js';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';

export class ListContactMessagesQueryDto extends PaginationQueryDto {
  @IsIn(CONTACT_MESSAGE_STATUSES)
  @IsOptional()
  status?: string;
}
