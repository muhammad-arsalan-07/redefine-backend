import { IsString, Length } from 'class-validator';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';
import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
} from '../categories.constants.js';

export class CreateCategoryDto {
  @IsString()
  @StripHtml()
  @Length(CATEGORY_NAME_MIN_LENGTH, CATEGORY_NAME_MAX_LENGTH)
  name!: string;
}