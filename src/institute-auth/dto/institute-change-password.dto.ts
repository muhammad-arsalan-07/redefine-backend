import { IsString, Length } from 'class-validator';
import {
  INSTITUTE_PASSWORD_MAX_LENGTH,
  INSTITUTE_PASSWORD_MIN_LENGTH,
} from '../institute-auth.constants.js';

export class InstituteChangePasswordDto {
  @IsString()
  @Length(1, INSTITUTE_PASSWORD_MAX_LENGTH)
  currentPassword!: string;

  @IsString()
  @Length(INSTITUTE_PASSWORD_MIN_LENGTH, INSTITUTE_PASSWORD_MAX_LENGTH)
  newPassword!: string;
}
