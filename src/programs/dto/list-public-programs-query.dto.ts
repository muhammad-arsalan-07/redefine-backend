import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Public catalogue filters. Unknown query keys are rejected by the global pipe. */
export class ListPublicProgramsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(SLUG_PATTERN)
  category?: string;

  @IsString()
  @MaxLength(100)
  @IsOptional()
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(SLUG_PATTERN)
  location?: string;
}
