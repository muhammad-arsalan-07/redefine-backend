import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, type Observable } from 'rxjs';
import { SKIP_ENVELOPE_KEY } from '../decorators/skip-envelope.decorator.js';
import type { PaginationMeta } from '../utils/pagination.js';

export interface SuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

interface PaginatedPayload {
  data: unknown;
  meta: PaginationMeta;
}

function isPaginatedPayload(value: unknown): value is PaginatedPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as { data?: unknown; meta?: unknown };
  return (
    'data' in candidate &&
    'meta' in candidate &&
    typeof candidate.meta === 'object' &&
    candidate.meta !== null
  );
}

/**
 * Wraps successful responses as `{ success: true, data, meta? }` exactly as
 * described in blueprint section 7.1. Services may return `{ data, meta }` for
 * paginated results; everything else becomes the `data` payload.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_ENVELOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return next.handle();
    }
    return next.handle().pipe(map((payload: unknown) => this.wrap(payload)));
  }

  private wrap(payload: unknown): SuccessEnvelope<unknown> {
    if (isPaginatedPayload(payload)) {
      return {
        success: true,
        data: payload.data,
        meta: payload.meta,
      };
    }

    return {
      success: true,
      data: payload,
    };
  }
}
