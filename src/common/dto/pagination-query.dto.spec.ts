import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PaginationQueryDto, SortOrder } from './pagination-query.dto.js';

describe('PaginationQueryDto', () => {
  it('applies defaults', async () => {
    const dto = plainToInstance(PaginationQueryDto, {});
    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
    expect(dto).toMatchObject({
      page: 1,
      limit: 10,
      order: SortOrder.Desc,
      sortBy: 'createdAt',
    });
  });

  it('converts query strings to numbers', async () => {
    const dto = plainToInstance(PaginationQueryDto, {
      page: '2',
      limit: '25',
      search: 'leadership',
      order: 'asc',
      sortBy: 'updatedAt',
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-12-31T23:59:59.000Z',
    });
    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
    expect(dto.page).toBe(2);
    expect(dto.limit).toBe(25);
    expect(dto.order).toBe(SortOrder.Asc);
    expect(dto.sortBy).toBe('updatedAt');
  });

  it('rejects a limit above 50 and a search longer than 100 characters', async () => {
    const dto = plainToInstance(PaginationQueryDto, {
      limit: '51',
      search: 'a'.repeat(101),
    });
    const errors = await validate(dto);
    const fields = errors.map((error) => error.property);

    expect(fields).toEqual(expect.arrayContaining(['limit', 'search']));
  });
});
