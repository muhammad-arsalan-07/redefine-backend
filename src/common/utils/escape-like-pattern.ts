/**
 * Escapes SQL `LIKE` metacharacters before handing a search term to Prisma's
 * parameterized `contains` filter. MySQL/MariaDB use backslash as the default
 * `LIKE` escape character, so `%`, `_` and `\` must be escaped by the caller;
 * Prisma still binds the value as a parameter and never interpolates it into SQL.
 */
export function escapeLikePattern(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
}
