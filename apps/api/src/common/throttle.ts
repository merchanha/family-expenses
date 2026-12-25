import { Injectable, SetMetadata, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { ClientIpRequest } from './http/client-ip';

export const CREDENTIAL_THROTTLE_KEY = 'tandem:credentialThrottle';

/**
 * Opts a route into the strict per-IP credential buckets ('auth', and 'refresh' where not skipped).
 * Every route is already in the looser global 'default' bucket (FOR-99, decision #44).
 */
export const CredentialThrottle = () => SetMetadata(CREDENTIAL_THROTTLE_KEY, true);

/** skipIf for the credential buckets: skip every route that didn't opt in. */
export function isNotCredentialRoute(ctx: ExecutionContext): boolean {
  const marked = (target: object) => Reflect.getMetadata(CREDENTIAL_THROTTLE_KEY, target) === true;
  return !(marked(ctx.getHandler()) || marked(ctx.getClass()));
}

/**
 * Global throttler guard keyed on the real client IP (FOR-113): `clientIp` is set by
 * clientIpMiddleware from the Pages proxy headers only when the proxy secret matches; else req.ip.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    const { clientIp, ip } = req as Partial<ClientIpRequest>;
    return super.getTracker({ ip: clientIp ?? ip });
  }
}
