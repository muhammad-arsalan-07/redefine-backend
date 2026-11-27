/**
 * Accepts international phone numbers with an optional leading `+`, digits,
 * spaces, hyphens, dots and parentheses, capped at 20 characters
 * (blueprint section 5.1).
 */
export const PHONE_REGEX = /^\+?[0-9\s().-]{7,20}$/;

/** Basic e-mail shape check; normalization is applied before validation. */
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
