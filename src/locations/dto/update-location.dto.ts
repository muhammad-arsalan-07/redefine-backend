import { IsString, Length } from 'class-validator';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';
import {
  LOCATION_NAME_MAX_LENGTH,
  LOCATION_NAME_MIN_LENGTH,
} from '../locations.constants.js';

export class UpdateLocationDto {
  @IsString()
  @StripHtml()
  @Length(LOCATION_NAME_MIN_LENGTH, LOCATION_NAME_MAX_LENGTH)
  name!: string;
}
