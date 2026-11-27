import { randomBytes } from 'node:crypto';
import {
  PROGRAM_SHORT_DESCRIPTION_MAX_LENGTH,
  PROGRAM_SLUG_SUFFIX_LENGTH,
} from './programs.constants.js';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Parses a strict `YYYY-MM-DD` calendar date at UTC midnight. `Date.UTC` maps
 * years 0-99 to 1900-1999, so the year is set explicitly to keep the check
 * accurate for every four-digit year.
 */
export function parseProgramDate(value: string): Date | undefined {
  if (!ISO_DATE_PATTERN.test(value)) {
    return undefined;
  }

  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }

  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }

  return date;
}

function todayUtc(): Date {
  const now = new Date();
  const today = new Date(0);
  today.setUTCFullYear(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  today.setUTCHours(0, 0, 0, 0);
  return today;
}

/** Accepts a real calendar date that is not earlier than today (UTC). */
export function isProgramStartDate(value: unknown): boolean {
  if (typeof value !== 'string') {
    return false;
  }

  const parsed = parseProgramDate(value);
  return parsed !== undefined && parsed.getTime() >= todayUtc().getTime();
}

/** Builds a stable slug from a title plus a six-character random suffix. */
export function generateProgramSlug(title: string): string {
  const base =
    title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'program';

  const bytes = randomBytes(PROGRAM_SLUG_SUFFIX_LENGTH);
  let suffix = '';

  for (const byte of bytes) {
    suffix += SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
  }

  return `${base}-${suffix}`;
}

/** Derives a short description from the sanitized long description. */
export function deriveShortDescription(description: string): string {
  const text = description.trim();

  if (text.length <= PROGRAM_SHORT_DESCRIPTION_MAX_LENGTH) {
    return text;
  }

  const slice = text.slice(0, PROGRAM_SHORT_DESCRIPTION_MAX_LENGTH);
  const wordBoundary = slice.lastIndexOf(' ');
  const shortDescription =
    wordBoundary > PROGRAM_SHORT_DESCRIPTION_MAX_LENGTH / 2
      ? slice.slice(0, wordBoundary)
      : slice;

  return shortDescription.trim();
}
