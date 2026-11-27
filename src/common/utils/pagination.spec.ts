import { buildPaginationMeta } from './pagination.js';

describe('buildPaginationMeta', () => {
  it('computes total pages', () => {
    expect(buildPaginationMeta(1, 10, 42)).toEqual({
      page: 1,
      limit: 10,
      total: 42,
      totalPages: 5,
    });
  });

  it('returns zero pages for an empty result set', () => {
    expect(buildPaginationMeta(1, 10, 0)).toEqual({
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0,
    });
  });

  it('guards against a zero or negative limit', () => {
    expect(buildPaginationMeta(2, 0, 5)).toEqual({
      page: 2,
      limit: 1,
      total: 5,
      totalPages: 5,
    });
  });
});
