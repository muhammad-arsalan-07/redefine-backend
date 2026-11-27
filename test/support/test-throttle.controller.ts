import { Controller, Get } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

/**
 * Test-only route with a deliberately low default limit so the 429 envelope
 * can be verified without sending 101 requests.
 */
@Controller('test-throttle')
export class TestThrottleController {
  @Get()
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  check(): { ok: true } {
    return { ok: true };
  }
}
