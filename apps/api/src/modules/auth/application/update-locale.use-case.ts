import { Injectable } from '@nestjs/common';
import type { UpdateLocaleInput } from '@tandem/shared';
import type { AuthUserContext } from '../../../common/auth/auth-context';
import { UserNotFoundError } from '../domain/auth.errors';
import { UserRepository } from '../domain/user.repository';

/** P7 (FOR-117): changes only the caller's own language; the target id always comes from the token. */
@Injectable()
export class UpdateLocaleUseCase {
  constructor(private readonly users: UserRepository) {}

  async execute(ctx: AuthUserContext, input: UpdateLocaleInput): Promise<void> {
    if (!(await this.users.findById(ctx.userId))) throw new UserNotFoundError();
    await this.users.updateLocale(ctx.userId, input.locale);
  }
}
