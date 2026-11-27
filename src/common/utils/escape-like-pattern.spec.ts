import { escapeLikePattern } from './escape-like-pattern.js';

describe('escapeLikePattern', () => {
  it('leaves ordinary search text unchanged', () => {
    expect(escapeLikePattern('Leadership workshop')).toBe(
      'Leadership workshop',
    );
  });

  it('escapes backslashes and SQL LIKE wildcards', () => {
    expect(escapeLikePattern('50%_\\query')).toBe('50\\%\\_\\\\query');
  });
});
