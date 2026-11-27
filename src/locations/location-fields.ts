import { randomBytes } from 'node:crypto';
import { LOCATION_SLUG_MAX_LENGTH } from './locations.constants.js';

const SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SLUG_SUFFIX_LENGTH = 6;

export function normalizeLocationName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

export function buildLocationNameKey(name: string): string {
  return normalizeLocationName(name).toLowerCase();
}

export function slugifyLocationName(name: string): string {
  const base =
    normalizeLocationName(name)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, LOCATION_SLUG_MAX_LENGTH) || 'location';

  return base;
}

export function generateLocationSlug(name: string): string {
  const base = slugifyLocationName(name).slice(
    0,
    Math.max(1, LOCATION_SLUG_MAX_LENGTH - SLUG_SUFFIX_LENGTH - 1),
  );
  const bytes = randomBytes(SLUG_SUFFIX_LENGTH);
  let suffix = '';

  for (const byte of bytes) {
    suffix += SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
  }

  return `${base}-${suffix}`;
}
