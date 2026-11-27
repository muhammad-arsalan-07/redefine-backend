import { randomBytes } from 'node:crypto';

/**
 * Central source for "valid format, but nonexistent" identifiers used by tests.
 *
 * All resources use numeric SQL primary keys serialized as strings. Values are
 * reserved sentinels: no fixture seeds them, so contract tests do not bake in a
 * specific numeric key.
 */
export type IdResource =
  | 'admin'
  | 'trainer'
  | 'contact'
  | 'institute'
  | 'category'
  | 'location'
  | 'program';

const NONEXISTENT_IDS: Record<IdResource, string> = {
  admin: '999999999',
  trainer: '999999997',
  contact: '999999998',
  institute: '999999996',
  category: '999999995',
  location: '999999994',
  program: '999999993',
};

/** A reserved, valid-format ID that no test fixture creates. */
export function nonexistentId(resource: IdResource): string {
  return NONEXISTENT_IDS[resource];
}

/** Invalid for the numeric string ID contract. */
export const INVALID_ID = 'not-a-valid-id';

/** Store-neutral random suffix for fixture slugs and unique field values. */
export function fixtureToken(): string {
  return randomBytes(6).toString('hex');
}
