import { IsBoolean } from 'class-validator';

/**
 * Admin suspension/reactivation of an institute account. Unknown fields are
 * rejected by the application's global `forbidNonWhitelisted` validation.
 */
export class UpdateInstituteAccountDto {
  @IsBoolean()
  isActive!: boolean;
}
