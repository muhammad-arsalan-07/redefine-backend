import { registerDecorator } from 'class-validator';
import { parseProgramDate } from '../program-fields.js';

const MESSAGE = 'startDate must be a valid YYYY-MM-DD date';

/**
 * Validates the program date format only. Admins may schedule programs in the
 * past; institute writes keep the stricter future-date validator.
 */
export function IsProgramDate(): PropertyDecorator {
  return (object: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isProgramDate',
      target: object.constructor,
      propertyName: propertyName.toString(),
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && parseProgramDate(value) !== undefined,
        defaultMessage: () => MESSAGE,
      },
    });
  };
}
