import { Transform } from 'class-transformer';
import sanitizeHtml from 'sanitize-html';

const HTML_ENTITY_DECODERS: ReadonlyArray<[RegExp, string]> = [
  [/&quot;/g, '"'],
  [/&#39;/g, "'"],
  [/&#x27;/gi, "'"],
  [/&apos;/g, "'"],
  // Decode ampersands last, but never when they encode "<" or ">" entities.
  [/&amp;(?!lt;|gt;|#60;|#x3c;|#62;|#x3e;)/gi, '&'],
];

/**
 * Strips all HTML tags from a string, collapses repeated whitespace and trims
 * the result. Non-string values are passed through unchanged so the DTO's type
 * validators can report them normally.
 *
 * sanitize-html encodes text characters as HTML entities. We decode only
 * ampersand and quote entities so legitimate business text like "R&D" is stored
 * and rendered as typed. "<" and ">" stay encoded so tag-forming characters
 * cannot reappear in stored text. Ampersands are decoded last so a literal
 * "&lt;" typed by a user is not turned into "<".
 */
export function StripHtml(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') {
      return value;
    }

    const stripped = sanitizeHtml(value, {
      allowedTags: [],
      allowedAttributes: {},
    });
    const normalized = stripped.replace(/\s+/g, ' ').trim();

    return HTML_ENTITY_DECODERS.reduce(
      (text, [entity, decoded]) => text.replace(entity, decoded),
      normalized,
    );
  });
}
