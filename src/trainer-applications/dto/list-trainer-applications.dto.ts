import { IsIn, IsOptional } from 'class-validator';
import {
  REGISTRATION_TYPES,
  RegistrationType,
} from '../../common/constants/registration.js';
import { APPLICATION_STATUSES } from '../../common/constants/status.js';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';

export class ListTrainerApplicationsQueryDto extends PaginationQueryDto {
  @IsIn(APPLICATION_STATUSES)
  @IsOptional()
  status?: string;

  @IsIn(REGISTRATION_TYPES)
  @IsOptional()
  registrationType?: RegistrationType;
}
