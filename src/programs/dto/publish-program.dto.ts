import { IsBoolean } from 'class-validator';

/** Publication state for an approved program. */
export class PublishProgramDto {
  @IsBoolean()
  isPublished!: boolean;
}
