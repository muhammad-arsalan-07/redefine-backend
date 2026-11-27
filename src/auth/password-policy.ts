import argon2, { type HashOptions } from 'argon2';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Argon2id parameters from blueprint section 11.1: at least 64 MiB of memory
 * and three iterations. These are shared by the API and the seed scripts.
 */
export const ARGON2_OPTIONS: HashOptions = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
};

const PASSWORD_CHARACTER_CLASSES = [
  /[a-z]/,
  /[A-Z]/,
  /\d/,
  /[^A-Za-z0-9\s]/,
] as const;

/**
 * A password is strong when it is 12–128 characters long and contains at
 * least three of: lowercase letters, uppercase letters, digits and symbols.
 * Whitespace is not treated as a symbol.
 */
export function isStrongPassword(password: string): boolean {
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH
  ) {
    return false;
  }

  const characterClasses = PASSWORD_CHARACTER_CLASSES.filter((pattern) =>
    pattern.test(password),
  );

  return characterClasses.length >= 3;
}

/**
 * Matches a password containing at least three of the four character classes.
 * Length is validated separately so the DTO can return a precise message.
 */
export const PASSWORD_COMPLEXITY_REGEX =
  /^(?:(?=.*[a-z])(?=.*[A-Z])(?=.*\d)|(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9\s])|(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z0-9\s])|(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]))/;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  return argon2.verify(passwordHash, password);
}
