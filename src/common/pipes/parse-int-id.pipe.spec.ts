import { BadRequestException } from '@nestjs/common';
import { ParseIntIdPipe } from './parse-int-id.pipe.js';

describe('ParseIntIdPipe', () => {
  const pipe = new ParseIntIdPipe();

  it('accepts a positive integer id serialized as a string', () => {
    expect(pipe.transform('42')).toBe('42');
  });

  it('rejects malformed, zero and unsafe ids with the existing 400 shape', () => {
    for (const value of ['not-an-id', '0', '-1', '9007199254740992', '']) {
      expect(() => pipe.transform(value)).toThrow(BadRequestException);
    }

    try {
      pipe.transform('not-an-id');
    } catch (error) {
      const exception = error as BadRequestException;
      expect(exception.getStatus()).toBe(400);
      expect(exception.getResponse()).toMatchObject({
        message: 'Invalid id',
        details: [{ field: 'id' }],
      });
    }
  });
});
