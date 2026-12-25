/** Auth tunables from env (src/config/env.ts), provided by AuthModule. Plain values → easy to fake. */
export class AuthSettings {
  constructor(
    readonly refreshTokenTtlDays: number,
    readonly passwordResetTtlMinutes: number,
    readonly webAppUrl: string,
    /** Decision #86 (FOR-151): how long the immediately-previous refresh token may be retried once. 0 = off. */
    readonly refreshReuseGraceSeconds: number = 30,
  ) {}
}
