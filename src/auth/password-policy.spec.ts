import { isStrongPassword } from './password-policy.js';

describe('isStrongPassword', () => {
  it('accepts a password with three character classes', () => {
    expect(isStrongPassword('MehnazMajeed2026')).toBe(true);
  });

  it('accepts a password with four character classes', () => {
    expect(isStrongPassword('MehnazMajeed2026!')).toBe(true);
  });

  it('accepts a password without uppercase', () => {
    expect(isStrongPassword('mehnazmajeed2026!')).toBe(true);
  });

  it('rejects passwords below the minimum length', () => {
    expect(isStrongPassword('Ab1!abcdef')).toBe(false);
  });

  it('rejects passwords above the maximum length', () => {
    expect(isStrongPassword('Ab1!'.repeat(43))).toBe(false);
  });

  it('rejects passwords with fewer than three character classes', () => {
    expect(isStrongPassword('mehnazmajeed2026')).toBe(false);
  });

  it('does not treat whitespace as a symbol', () => {
    expect(isStrongPassword('Abcdefghijklm N')).toBe(false);
  });
});
