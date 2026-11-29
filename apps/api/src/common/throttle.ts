import { SetMetadata, type ExecutionContext } from '@nestjs/common';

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
