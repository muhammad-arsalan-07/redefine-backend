import { Prisma } from '../../generated/prisma/client.js';

export interface SqlErrorResolution {
  statusCode: number;
  error: string;
  message: string;
}

const SQL_ERRORS: Record<string, SqlErrorResolution> = {
  P2002: {
    statusCode: 409,
    error: 'Conflict',
    message: 'A record with this value already exists',
  },
  P2025: {
    statusCode: 404,
    error: 'Not Found',
    message: 'Record not found',
  },
  P2003: {
    statusCode: 409,
    error: 'Conflict',
    message: 'Related record is in use',
  },
  P2023: {
    statusCode: 400,
    error: 'Bad Request',
    message: 'Invalid identifier',
  },
};

/**
 * Maps Prisma's known-request codes onto the existing HTTP error envelope.
 * The codes are fixed strings from Prisma; no database text is exposed.
 */
export function resolvePrismaError(exception: unknown): SqlErrorResolution | undefined {
  if (typeof exception !== 'object' || exception === null) {
    return undefined;
  }

  const code = (exception as { code?: unknown }).code;
  if (typeof code !== 'string') {
    return undefined;
  }

  return SQL_ERRORS[code];
}

/**
 * Returns the unique constraint identifiers for a P2002 error. Prisma's plain
 * client reports `meta.target`; the MariaDB driver adapter reports the index
 * under `meta.driverAdapterError.cause.constraint`, so both shapes are read.
 */
export function prismaUniqueFields(exception: unknown): string[] {
  if (
    !(exception instanceof Prisma.PrismaClientKnownRequestError) ||
    exception.code !== 'P2002'
  ) {
    return [];
  }

  const meta = exception.meta as
    | {
        target?: unknown;
        driverAdapterError?: {
          cause?: { constraint?: { index?: unknown; fields?: unknown } };
        };
      }
    | undefined;
  const constraint = meta?.driverAdapterError?.cause?.constraint;
  const candidates: unknown[] = [
    meta?.target,
    constraint?.index,
    constraint?.fields,
  ];

  return candidates.flatMap((candidate) => {
    if (Array.isArray(candidate)) {
      return candidate.flatMap((field) =>
        typeof field === 'string' || typeof field === 'number'
          ? [String(field)]
          : [],
      );
    }
    return typeof candidate === 'string' || typeof candidate === 'number'
      ? [String(candidate)]
      : [];
  });
}
