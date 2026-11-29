import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';
import { ApiErrorCode } from '@tandem/shared';
import { AiSettings } from '../application/ai-settings';

/** Flag off → the feature doesn't exist: 404 on every /ai route except status (#45). */
@Injectable()
export class AiEnabledGuard implements CanActivate {
  constructor(private readonly settings: AiSettings) {}

  canActivate(): boolean {
    if (!this.settings.enabled) throw new NotFoundException({ message: 'Not found', error: ApiErrorCode.NOT_FOUND });
    return true;
  }
}
