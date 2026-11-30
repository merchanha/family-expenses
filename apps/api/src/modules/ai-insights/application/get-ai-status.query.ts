import { Injectable } from '@nestjs/common';
import type { AiStatus } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { AiTextGenerator } from '../domain/ai-text-generator';
import { AiAllowance } from './ai-allowance';
import { AiSettings } from './ai-settings';

/** GET /ai/status — always mounted; how the web learns the flag and today's allowance (#45). */
@Injectable()
export class GetAiStatusQuery {
  constructor(
    private readonly settings: AiSettings,
    private readonly generator: AiTextGenerator,
    private readonly allowance: AiAllowance,
  ) {}

  async execute(ctx: HouseholdContext): Promise<AiStatus> {
    if (!this.settings.enabled) return { enabled: false, available: false, usage: null };
    return { enabled: true, available: this.generator.available, usage: await this.allowance.today(ctx) };
  }
}
