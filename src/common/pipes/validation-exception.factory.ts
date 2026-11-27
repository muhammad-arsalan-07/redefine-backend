import { UnprocessableEntityException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

export interface ValidationErrorDetail {
  field: string;
  messages: string[];
}

/**
 * Flattens class-validator errors into the `details` format required by
 * blueprint section 7.1. Nested validation errors use dotted field paths.
 */
export function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
): ValidationErrorDetail[] {
  const details: ValidationErrorDetail[] = [];

  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const messages = error.constraints ? Object.values(error.constraints) : [];

    if (messages.length > 0) {
      details.push({ field, messages });
    }

    if (error.children && error.children.length > 0) {
      details.push(...flattenValidationErrors(error.children, field));
    }
  }

  return details;
}

/**
 * Converts class-validator errors into a 422 response with field-level
 * details. The global exception filter adds the rest of the error envelope.
 */
export function validationExceptionFactory(
  errors: ValidationError[],
): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: 'Validation failed',
    error: 'Unprocessable Entity',
    details: flattenValidationErrors(errors),
  });
}
