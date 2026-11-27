import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  Equals,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PHONE_REGEX } from '../../common/constants/regex.js';
import {
  ORGANIZATION_SIZES,
  REGISTRATION_TYPES,
  RegistrationType,
  type OrganizationSize,
} from '../../common/constants/registration.js';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator.js';
import { StripHtml } from '../../common/decorators/strip-html.decorator.js';

function typeOf(dto: { registrationType?: RegistrationType }): RegistrationType {
  return dto.registrationType ?? RegistrationType.Individual;
}

function isIndividual(dto: { registrationType?: RegistrationType }): boolean {
  return typeOf(dto) === RegistrationType.Individual;
}

function isInstitute(dto: { registrationType?: RegistrationType }): boolean {
  return typeOf(dto) === RegistrationType.Institute;
}

/** Normalizes `keySkills` from an array or a comma-separated string. */
function normalizeKeySkills({ value }: { value: unknown }): unknown {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const list = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : value;

  if (!Array.isArray(list)) {
    return value;
  }

  const normalized = list
    .map((item) => (typeof item === 'string' ? item.trim() : item))
    .filter((item) => item !== '');

  return [...new Set(normalized)];
}

/**
 * Public partner registration creation (CR-02).
 *
 * A single endpoint accepts both registration types. Fields are validated only
 * for the selected `registrationType`; `TrainerApplicationsService` rejects
 * fields that belong to the other type with a 422. `qualifications`,
 * `profileUrl` and any password-hash field are intentionally absent, so the
 * global `forbidNonWhitelisted` pipe rejects them.
 */
export class CreateTrainerApplicationDto {
  @IsOptional()
  @IsIn(REGISTRATION_TYPES)
  registrationType?: RegistrationType;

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
  city!: string;

  @IsString()
  @StripHtml()
  @Length(30, 1500)
  introduction!: string;

  // Individual trainer fields
  @ValidateIf(isIndividual)
  @IsString()
  @StripHtml()
  @Length(2, 100)
  fullName?: string;

  @ValidateIf((dto) => isIndividual(dto) && dto.professionalTitle !== undefined)
  @IsString()
  @StripHtml()
  @MaxLength(100)
  professionalTitle?: string;

  @ValidateIf((dto) => isIndividual(dto) && dto.expertise !== undefined)
  @IsString()
  @StripHtml()
  @MaxLength(200)
  expertise?: string;

  @Transform(({ value }: { value: unknown }) => {
    if (value === '' || value === null || value === undefined) {
      return undefined;
    }

    const parsed = Number(value);
    return Number.isNaN(parsed) ? value : parsed;
  })
  @ValidateIf(
    (dto) => isIndividual(dto) && dto.yearsOfExperience !== undefined,
  )
  @IsInt()
  @Min(0)
  @Max(60)
  yearsOfExperience?: number;

  @Transform(normalizeKeySkills)
  @ValidateIf((dto) => isIndividual(dto) && dto.keySkills !== undefined)
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  keySkills?: string[];

  // Training company / institute fields
  @ValidateIf(isInstitute)
  @IsString()
  @StripHtml()
  @Length(2, 150)
  organizationName?: string;

  @ValidateIf((dto) => isInstitute(dto) && dto.industryFocus !== undefined)
  @IsString()
  @StripHtml()
  @MaxLength(100)
  industryFocus?: string;

  @ValidateIf((dto) => isInstitute(dto) && dto.organizationSize !== undefined)
  @IsIn(ORGANIZATION_SIZES)
  organizationSize?: OrganizationSize;

  @ValidateIf(
    (dto) => isInstitute(dto) && dto.registrationNumber !== undefined,
  )
  @IsString()
  @StripHtml()
  @MaxLength(50)
  registrationNumber?: string;

  /**
   * Institute-only. The frontend validates the confirmation field; the API
   * accepts only `password` and hashes it with the shared argon2id helper.
   */
  @ValidateIf(isInstitute)
  @IsString()
  @Length(8, 128)
  password?: string;

  @IsBoolean()
  @Equals(true)
  consentAccepted!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  website?: string;
}
