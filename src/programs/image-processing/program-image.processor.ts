import { createHash } from 'node:crypto';
import { UnprocessableEntityException } from '@nestjs/common';
import sharp, { type Metadata } from 'sharp';
import {
  PROGRAM_IMAGE_CONTENT_TYPE,
  PROGRAM_IMAGE_HEIGHT,
  PROGRAM_IMAGE_MAX_INPUT_PIXELS,
  PROGRAM_IMAGE_MAX_STORED_BYTES,
  PROGRAM_IMAGE_MIN_HEIGHT,
  PROGRAM_IMAGE_MIN_WIDTH,
  PROGRAM_IMAGE_WEBP_QUALITY,
  PROGRAM_IMAGE_WIDTH,
} from '../programs.constants.js';

export interface ProcessedProgramImage {
  contentType: 'image/webp';
  data: Buffer;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
}

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);

function invalidImage(message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: 'Validation failed',
    error: 'Unprocessable Entity',
    details: [{ field: 'image', messages: [message] }],
  });
}

function isAnimatedWebp(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  if (
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return false;
  }

  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === 'ANIM' || chunkId === 'ANMF') return true;
    if (chunkId === 'VP8X' && dataStart < buffer.length) {
      const flags = buffer[dataStart];
      if ((flags & 0x02) !== 0) return true; // animation flag
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return false;
}

function detectAllowedImage(buffer: Buffer): 'jpeg' | 'png' | 'webp' {
  if (buffer.length < 12) {
    throw invalidImage('Image file is corrupt or unsupported');
  }

  const isJpeg =
    buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP';
  const isGif =
    buffer.toString('ascii', 0, 6) === 'GIF87a' ||
    buffer.toString('ascii', 0, 6) === 'GIF89a';
  const isSvg =
    buffer
      .subarray(0, Math.min(buffer.length, 256))
      .toString('utf8')
      .trimStart()
      .startsWith('<');

  if (isGif) {
    throw invalidImage('GIF images are not allowed');
  }
  if (isSvg) {
    throw invalidImage('SVG images are not allowed');
  }
  if (isJpeg) return 'jpeg';
  if (isPng) return 'png';
  if (isWebp) return 'webp';

  throw invalidImage('Only JPEG, PNG, or WebP images are allowed');
}

function orientedDimensions(
  width: number | undefined,
  height: number | undefined,
  orientation: number | undefined,
): { width: number; height: number } {
  if (!width || !height) {
    throw invalidImage('Image dimensions could not be read');
  }
  // EXIF orientations 5-8 swap width/height.
  if (orientation && orientation >= 5 && orientation <= 8) {
    return { width: height, height: width };
  }
  return { width, height };
}

export async function processProgramImage(
  input: Buffer,
): Promise<ProcessedProgramImage> {
  const detected = detectAllowedImage(input);
  if (detected === 'webp' && isAnimatedWebp(input)) {
    throw invalidImage('Animated images are not allowed');
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(input, {
      limitInputPixels: PROGRAM_IMAGE_MAX_INPUT_PIXELS,
    }).metadata();
  } catch {
    throw invalidImage('Image file is corrupt or undecodable');
  }

  if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
    throw invalidImage('Only JPEG, PNG, or WebP images are allowed');
  }
  // Trust actual decoded format, but also require magic-byte detection matched an allowed type.
  if (metadata.format !== detected) {
    throw invalidImage('Image file content does not match a supported image type');
  }
  if ((metadata.pages ?? 1) > 1) {
    throw invalidImage('Animated images are not allowed');
  }

  const { width, height } = orientedDimensions(
    metadata.width,
    metadata.height,
    metadata.orientation,
  );
  if (width < PROGRAM_IMAGE_MIN_WIDTH || height < PROGRAM_IMAGE_MIN_HEIGHT) {
    throw invalidImage(
      `Image must be at least ${PROGRAM_IMAGE_MIN_WIDTH}x${PROGRAM_IMAGE_MIN_HEIGHT} pixels`,
    );
  }

  const qualities = [
    PROGRAM_IMAGE_WEBP_QUALITY,
    70,
    60,
    50,
    40,
    30,
    20,
  ];
  let output: Buffer | undefined;
  for (const quality of qualities) {
    let candidate: Buffer;
    try {
      candidate = await sharp(input, {
        limitInputPixels: PROGRAM_IMAGE_MAX_INPUT_PIXELS,
      })
        .rotate()
        .resize(PROGRAM_IMAGE_WIDTH, PROGRAM_IMAGE_HEIGHT, {
          fit: 'cover',
          position: 'centre',
        })
        .webp({ quality })
        .toBuffer();
    } catch {
      throw invalidImage('Image file is corrupt or undecodable');
    }
    if (candidate.length <= PROGRAM_IMAGE_MAX_STORED_BYTES) {
      output = candidate;
      break;
    }
    output = candidate; // Keep last attempt; we'll reject below if none fit.
  }

  if (!output || output.length > PROGRAM_IMAGE_MAX_STORED_BYTES) {
    throw invalidImage('Processed image exceeds the 400 KB size limit');
  }

  return {
    contentType: PROGRAM_IMAGE_CONTENT_TYPE,
    data: output,
    width: PROGRAM_IMAGE_WIDTH,
    height: PROGRAM_IMAGE_HEIGHT,
    bytes: output.length,
    sha256: createHash('sha256').update(output).digest('hex'),
  };
}
