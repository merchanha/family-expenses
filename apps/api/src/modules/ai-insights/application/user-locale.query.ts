import { Injectable } from '@nestjs/common';
import type { Locale } from '@tandem/shared';
import { PrismaService } from '../../../prisma/prisma.service';

/** Read-only: the caller's language (#61). Always from User.locale on the server, never a client param. */
@Injectable()
export class UserLocaleQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string): Promise<Locale> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { locale: true } });
    return user.locale;
  }
}
