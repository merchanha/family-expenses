import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../../common/clock';
import { hashToken } from '../../../common/secure-token';
import { AuthSettings } from '../domain/auth-settings';
import { InvalidRefreshTokenError } from '../domain/auth.errors';
import { RefreshTokenRecord, RefreshTokenRepository } from '../domain/refresh-token.repository';
import { IssuedSession, SessionIssuer } from './session-issuer';

/**
 * Rotate a refresh token (Decision #5). Presenting a token that was already rotated or revoked is
 * treated as theft: the whole family is revoked and the caller must sign in again.
 *
 * Grace (Decision #86, FOR-151): if the browser lost the response of a refresh (reload, network
 * drop), it still holds the previous token P while the API already issued P's successor S. Within
 * REFRESH_REUSE_GRACE_SECONDS of P's rotation, and only while S is still unused, presenting P
 * rotates S: S is revoked (nobody ever received it) and a fresh successor is issued. Tokens are
 * stored hashed only, so S itself can't be handed out again. Each token gets at most one grace use:
 * afterwards S is no longer unused, so presenting P again is reuse and revokes the family.
 */
@Injectable()
export class RefreshSessionUseCase {
  private readonly logger = new Logger(RefreshSessionUseCase.name);

  constructor(
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly sessions: SessionIssuer,
    private readonly settings: AuthSettings,
    private readonly clock: Clock,
  ) {}

  async execute(rawToken: string | undefined): Promise<IssuedSession> {
    if (!rawToken) throw new InvalidRefreshTokenError();
    const now = this.clock.now();
    const tokenHash = hashToken(rawToken);
    let current = await this.refreshTokens.findByHash(tokenHash);
    if (!current) throw new InvalidRefreshTokenError();

    if (!current.revokedAt) {
      if (current.expiresAt.getTime() <= now.getTime()) throw new InvalidRefreshTokenError();
      const rotated = await this.rotate(current, now);
      if (rotated) return rotated;
      // Lost a race with another use of the same token: re-read and judge it as an already-rotated token.
      current = await this.refreshTokens.findByHash(tokenHash);
      if (!current) throw new InvalidRefreshTokenError();
    }

    const graced = await this.graceRetry(current, now);
    if (graced) return graced;
    await this.revokeFamilyOnReuse(current.familyId, current.userId, now);
    throw new InvalidRefreshTokenError();
  }

  /** The grace path: only for the immediately-previous token, inside the window, while its successor is unused. */
  private async graceRetry(previous: RefreshTokenRecord, now: Date): Promise<IssuedSession | null> {
    const graceMs = this.settings.refreshReuseGraceSeconds * 1000;
    if (graceMs <= 0 || !previous.revokedAt || !previous.replacedById) return null;
    if (now.getTime() - previous.revokedAt.getTime() > graceMs) return null;
    const successor = await this.refreshTokens.findById(previous.replacedById);
    if (!successor || successor.revokedAt || successor.familyId !== previous.familyId) return null;
    if (successor.expiresAt.getTime() <= now.getTime()) return null;
    // Same compare-and-set as a normal rotation: of two concurrent grace uses only one wins.
    const session = await this.rotate(successor, now);
    if (session) this.logger.log(`Refresh retried within the grace window; successor reissued (userId=${previous.userId})`);
    return session;
  }

  private async rotate(current: RefreshTokenRecord, now: Date): Promise<IssuedSession | null> {
    const next = this.sessions.nextInFamily(current.userId, current.familyId);
    const rotated = await this.refreshTokens.rotate(current.id, next.record, now);
    if (!rotated) return null;
    return this.sessions.finish(current.userId, next.raw, rotated.expiresAt);
  }

  private async revokeFamilyOnReuse(familyId: string, userId: string, now: Date): Promise<void> {
    this.logger.warn(`Refresh token reuse detected; revoking session family (userId=${userId})`);
    await this.refreshTokens.revokeFamily(familyId, now);
  }
}
