import {
  Equals,
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator.js';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';
import { PHONE_REGEX } from '../../common/constants/regex.js';

/**
 * Public institute application creation (blueprint sections 5.4 and 7.4).
 * `status` and every account field are server-set; `password` is the only
 * new client field and is hashed immediately by the service.
 * `confirmPassword` is a frontend-only check and is rejected here by the
 * global `forbidNonWhitelisted` rule. The `website` field is a honeypot and
 * must stay empty.
 */
export class CreateInstituteApplicationDto {
  @IsString()
  @StripHtml()
  @Length(2, 150)
  companyName!: string;

  @IsString()
  @StripHtml()
  @Length(2, 100)
  contactPersonName!: string;

  @NormalizeEmail()
  @IsString()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Matches(PHONE_REGEX)
  phone!: string;

  @IsString()
  @StripHtml()
  @Length(2, 100)
  industry!: string;

  @IsString()
  @StripHtml()
  @Length(20, 2000)
  requirements!: string;

  @IsOptional()
  @IsString()
  @StripHtml()
  @MaxLength(2000)
  message?: string;

  @IsBoolean()
  @Equals(true)
  consentAccepted!: boolean;

  @IsString()
  @Length(8, 128)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  website?: string;
}
