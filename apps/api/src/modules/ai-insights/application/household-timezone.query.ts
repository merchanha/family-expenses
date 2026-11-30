import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

/** Read-only: the household's IANA timezone (the AI allowance resets at its midnight, #46). */
@Injectable()
export class HouseholdTimezoneQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(householdId: string): Promise<string> {
    const household = await this.prisma.household.findUniqueOrThrow({ where: { id: householdId }, select: { timezone: true } });
    return household.timezone;
  }
}
