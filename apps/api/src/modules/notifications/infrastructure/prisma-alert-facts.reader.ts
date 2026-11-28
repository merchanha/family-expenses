import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { dateOnlyToDate, monthPeriod } from '../../../common/period';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  AlertFactsReader,
  type CategoryBudgetMonth,
  type ExpenseTotals,
  type HouseholdAlertSettings,
} from '../domain/notification.repository';

const dec = (v: { toString(): string } | null | undefined) => new Decimal(v ? v.toString() : 0);

/** Whole-household sums in SQL over transactionDate (never createdAt); no partner filter (#24, #25). */
@Injectable()
export class PrismaAlertFactsReader extends AlertFactsReader {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async householdSettings(householdId: string): Promise<HouseholdAlertSettings> {
    const h = await this.prisma.household.findUniqueOrThrow({
      where: { id: householdId },
      select: { timezone: true, defaultCurrency: true },
    });
    return { timezone: h.timezone, currency: h.defaultCurrency };
  }

  async categoryBudgetMonth(householdId: string, categoryId: string, year: number, month: number): Promise<CategoryBudgetMonth | null> {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, householdId }, select: { name: true } });
    if (!category) return null;
    const period = monthPeriod(year, month);
    const [budget, sum] = await Promise.all([
      this.prisma.budget.findFirst({ where: { householdId, categoryId, year, month }, select: { amount: true } }),
      this.prisma.transaction.aggregate({
        where: {
          householdId,
          categoryId,
          type: 'EXPENSE',
          transactionDate: { gte: dateOnlyToDate(period.from), lte: dateOnlyToDate(period.to) },
        },
        _sum: { amount: true },
      }),
    ]);
    return { categoryName: category.name, budget: budget ? dec(budget.amount) : null, spent: dec(sum._sum.amount) };
  }

  async expensesBetween(householdId: string, from: string, to: string): Promise<ExpenseTotals> {
    const groups = await this.prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { householdId, type: 'EXPENSE', transactionDate: { gte: dateOnlyToDate(from), lte: dateOnlyToDate(to) } },
      _sum: { amount: true },
    });
    const byCategory = new Map<string, Decimal>();
    let total = new Decimal(0);
    for (const g of groups) {
      const amount = dec(g._sum.amount);
      byCategory.set(g.categoryId, amount);
      total = total.plus(amount);
    }
    return { total, byCategory };
  }

  async categoryNames(householdId: string, categoryIds: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const rows = await this.prisma.category.findMany({
      where: { householdId, id: { in: [...categoryIds] } },
      select: { id: true, name: true },
    });
    return new Map(rows.map((r) => [r.id, r.name]));
  }
}
