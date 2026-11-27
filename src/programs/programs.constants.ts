/** Program lifecycle and content constants. Category/location are managed collections. */

export enum ProgramStatus {
  Pending = 'pending',
  Approved = 'approved',
  Rejected = 'rejected',
}

export const PROGRAM_STATUSES = Object.values(ProgramStatus);

export enum ProgramSource {
  Admin = 'admin',
  Institute = 'institute',
}

export const PROGRAM_SOURCES = Object.values(ProgramSource);

/** Currency is server-set; clients cannot choose or change it. */
export const PROGRAM_CURRENCY = 'PKR';

export const PROGRAM_SHORT_DESCRIPTION_MAX_LENGTH = 140;
export const PROGRAM_SLUG_SUFFIX_LENGTH = 6;
export const PROGRAM_START_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The public catalogue is a bounded feed, not a paginated admin surface. */
export const PUBLIC_PROGRAMS_MAX_ITEMS = 500;

export const APPROVED_PROGRAM_DELETE_MESSAGE =
  'Ask the RE-DEFINE team to unpublish it';

export const PROGRAM_PUBLISH_STATUS_MESSAGE =
  'Only approved programs can be published or unpublished';

export const PROGRAM_IMAGE_FIELD = 'image';
export const PROGRAM_IMAGE_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const PROGRAM_IMAGE_MAX_INPUT_PIXELS = 40_000_000;
export const PROGRAM_IMAGE_MIN_WIDTH = 600;
export const PROGRAM_IMAGE_MIN_HEIGHT = 375;
export const PROGRAM_IMAGE_WIDTH = 1200;
export const PROGRAM_IMAGE_HEIGHT = 750;
export const PROGRAM_IMAGE_WEBP_QUALITY = 80;
export const PROGRAM_IMAGE_MAX_STORED_BYTES = 400 * 1024;
export const PROGRAM_IMAGE_CONTENT_TYPE = 'image/webp' as const;
