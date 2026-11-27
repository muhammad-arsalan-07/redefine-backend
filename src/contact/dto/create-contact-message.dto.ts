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
import { PHONE_REGEX } from '../../common/constants/regex.js';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator.js';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';

/**
 * Public contact message creation (blueprint sections 5.5 and 7.4).
 * `status` is never accepted from the client; the schema defaults it to
 * `new`. The `website` field is a honeypot and must stay empty.
 */
export class CreateContactMessageDto {
  @IsString()
  @StripHtml()
  @Length(2, 100)
  name!: string;

  @NormalizeEmail()
  @IsString()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_REGEX)
  phone?: string;

  @IsString()
  @StripHtml()
  @Length(3, 150)
  subject!: string;

  @IsString()
  @StripHtml()
  @Length(10, 3000)
  message!: string;

  @IsBoolean()
  @Equals(true)
  consentAccepted!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  website?: string;
}
