import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';

const THROTTLER_LIMIT_METADATA = 'THROTTLER:LIMIT';
const THROTTLER_TTL_METADATA = 'THROTTLER:TTL';

/**
 * Extends the built-in guard so named throttlers are opt-in via `@Throttle`.
 *
 * The default `default` throttler applies to every route. Named throttlers
 * (`form`, `login`, `admin`) only apply when the route or controller declares
 * them, for example `@Throttle({ form: RATE_LIMITS.form })`. This prevents
 * every route from accidentally inheriting the 5-per-hour form limit.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async handleRequest(
    requestProps: ThrottlerRequest,
  ): Promise<boolean> {
    const { context, throttler } = requestProps;

    if (
      throttler.name &&
      throttler.name !== 'default' &&
      !this.isThrottlerSelected(
        context.getHandler(),
        context.getClass(),
        throttler.name,
      )
    ) {
      return true;
    }

    return super.handleRequest(requestProps);
  }

  private isThrottlerSelected(
    handler: Function,
    controller: Function,
    name: string,
  ): boolean {
    const targets = [handler, controller];
    const limit = this.reflector.getAllAndOverride<number>(
      `${THROTTLER_LIMIT_METADATA}${name}`,
      targets,
    );
    const ttl = this.reflector.getAllAndOverride<number>(
      `${THROTTLER_TTL_METADATA}${name}`,
      targets,
    );

    return limit !== undefined || ttl !== undefined;
  }
}
