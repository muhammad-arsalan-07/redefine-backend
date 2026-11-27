import { registerDecorator } from 'class-validator';
import { isProgramStartDate } from '../program-fields.js';

const MESSAGE =
  'startDate must be a valid YYYY-MM-DD date not earlier than today';

/** Rejects malformed dates, impossible calendar dates and past dates. */
export function IsProgramStartDate(): PropertyDecorator {
  return (object: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isProgramStartDate',
      target: object.constructor,
      propertyName: propertyName.toString(),
      validator: {
        validate: (value: unknown) => isProgramStartDate(value),
        defaultMessage: () => MESSAGE,
      },
    });
  };
}
