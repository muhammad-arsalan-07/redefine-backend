import { BadRequestException, type PipeTransform } from '@nestjs/common';

const NUMERIC_ID_PATTERN = /^\d+$/;

/**
 * Validates a positive integer primary key serialized as a string. All SQL-backed
 * modules use this pipe so clients receive one consistent 400 error shape.
 */
export class ParseIntIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (
      typeof value !== 'string' ||
      !NUMERIC_ID_PATTERN.test(value) ||
      !Number.isSafeInteger(Number(value)) ||
      Number(value) <= 0
    ) {
      throw new BadRequestException({
        message: 'Invalid id',
        error: 'Bad Request',
        details: [
          {
            field: 'id',
            messages: ['id must be a positive integer'],
          },
        ],
      });
    }

    return value;
  }
}
