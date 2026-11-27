export interface StoredProgramImage {
  contentType: 'image/webp';
  data: Buffer;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
}

export interface ProgramImageMeta {
  programId: string;
  sha256: string;
}

/**
 * Storage boundary for processed program images. The SQL implementation stores
 * binary data in the `program_images` table; another implementation (for
 * example Cloudinary or S3) could replace it later without changing
 * controllers or the public/admin/institute response contracts.
 */
export interface ProgramImageStorage {
  save(
    programId: string,
    image: Omit<StoredProgramImage, 'contentType'> & { contentType: 'image/webp' },
  ): Promise<ProgramImageMeta>;
  get(programId: string): Promise<StoredProgramImage | null>;
  getMeta(programId: string): Promise<ProgramImageMeta | null>;
  getMetas(programIds: string[]): Promise<Map<string, ProgramImageMeta>>;
  /** Returns the eight-character sha256 prefix per program id without loading bytes. */
  versionHashes(programIds: string[]): Promise<Map<string, string>>;
  remove(programId: string): Promise<void>;
}

export const PROGRAM_IMAGE_STORAGE = Symbol('PROGRAM_IMAGE_STORAGE');
