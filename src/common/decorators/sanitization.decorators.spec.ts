import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { NormalizeEmail } from './normalize-email.decorator.js';
import { StripHtml } from './strip-html.decorator.js';

class SanitizationDto {
  @StripHtml()
  text!: unknown;

  @NormalizeEmail()
  email!: unknown;
}

function strip(text: unknown): unknown {
  return plainToInstance(SanitizationDto, { text, email: 'a@b.com' }).text;
}

describe('sanitization decorators', () => {
  it('strips HTML, removes script contents, collapses whitespace and trims', () => {
    const dto = plainToInstance(SanitizationDto, {
      text: '  <b>Hello</b>   <script>alert("x")</script>   world  ',
      email: '  Contact@Example.COM ',
    });

    expect(dto.text).toBe('Hello world');
    expect(dto.email).toBe('contact@example.com');
  });

  it('passes non-string values through unchanged', () => {
    const dto = plainToInstance(SanitizationDto, {
      text: 123,
      email: null,
    });

    expect(dto.text).toBe(123);
    expect(dto.email).toBeNull();
  });

  it('preserves ampersands in plain text', () => {
    expect(strip('Learning & Development Consultant')).toBe(
      'Learning & Development Consultant',
    );
    expect(strip('Executive & Team Retreats')).toBe('Executive & Team Retreats');
  });

  it('decodes quote entities when sanitize-html encodes them', () => {
    expect(strip('He said &quot;hello&quot; and &#39;bye&#39;')).toBe(
      'He said "hello" and \'bye\'',
    );
  });

  it('strips tags and removes script/style content', () => {
    expect(strip('<b>Bold</b> <i>italic</i>')).toBe('Bold italic');
    expect(strip('before<script>alert("x")</script>after')).toBe('beforeafter');
    expect(strip('before<style>body{color:red}</style>after')).toBe(
      'beforeafter',
    );
  });

  it('keeps "<" and ">" encoded so tag-forming characters cannot reappear', () => {
    expect(strip('5 > 3 & 2 < 4')).toBe('5 &gt; 3 & 2 &lt; 4');

    const strippedTag = String(strip('<not-a-tag>'));
    expect(strippedTag).not.toContain('<');
    expect(strippedTag).not.toContain('>');
  });

  it('handles mixed input safely', () => {
    expect(strip('  A & B <b>bold</b> <script>x()</script> 5 < 6  ')).toBe(
      'A & B bold 5 &lt; 6',
    );
  });

  it('does not double-decode a literal "&lt;" typed by a user', () => {
    expect(strip('Use &lt;tag&gt; literally')).toBe(
      'Use &lt;tag&gt; literally',
    );
    expect(strip('Already encoded &amp; and &lt;')).toBe(
      'Already encoded & and &lt;',
    );
  });

  it('is idempotent when the transform runs again on its output', () => {
    const cases = [
      'Learning & Development Consultant',
      '5 > 3 & 2 < 4',
      'Use &lt;tag&gt; literally',
      'A &amp; B',
      'He said &quot;hello&quot;',
      '  <b>Hello</b> <script>alert(1)</script> world  ',
    ];

    for (const value of cases) {
      const once = strip(value);
      const twice = strip(once);
      expect(twice).toBe(once);
    }
  });
});
