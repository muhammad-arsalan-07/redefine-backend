import { randomBytes } from 'node:crypto';
import { CATEGORY_SLUG_MAX_LENGTH } from './categories.constants.js';

const SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SLUG_SUFFIX_LENGTH = 6;

export function normalizeCategoryName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

export function buildCategoryNameKey(name: string): string {
  return normalizeCategoryName(name).toLowerCase();
}

export function slugifyCategoryName(name: string): string {
  const base =
    normalizeCategoryName(name)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, CATEGORY_SLUG_MAX_LENGTH) || 'category';

  return base;
}

export function generateCategorySlug(name: string): string {
  const base = slugifyCategoryName(name).slice(
    0,
    Math.max(1, CATEGORY_SLUG_MAX_LENGTH - SLUG_SUFFIX_LENGTH - 1),
  );
  const bytes = randomBytes(SLUG_SUFFIX_LENGTH);
  let suffix = '';

  for (const byte of bytes) {
    suffix += SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
  }

  return `${base}-${suffix}`;
}