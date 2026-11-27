import { IsEnum } from 'class-validator';
import { ContactMessageStatus } from '../../common/constants/status.js';

/**
 * Admin update for a contact message (blueprint sections 5.5 and 7.6).
 * `handled` stamps `handledAt`/`handledBy`; `new` reopens the message and
 * clears both audit fields.
 */
export class UpdateContactMessageDto {
  @IsEnum(ContactMessageStatus)
  status!: ContactMessageStatus;
}
