import { Transform } from 'class-transformer';

/**
 * Trims and lowercases an e-mail address. Non-string values are passed
 * through unchanged so the DTO's type validators can report them normally.
 */
export function NormalizeEmail(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') {
      return value;
    }

    return value.trim().toLowerCase();
  });
}
