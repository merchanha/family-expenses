import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications';
import { ArchiveSavingsGoalUseCase } from './application/archive-savings-goal.use-case';
import { ContributionRules } from './application/contribution-rules';
import { CreateContributionUseCase } from './application/create-contribution.use-case';
import { CreateSavingsGoalUseCase } from './application/create-savings-goal.use-case';
import { DeleteContributionUseCase } from './application/delete-contribution.use-case';
import { DeleteSavingsGoalUseCase } from './application/delete-savings-goal.use-case';
import { GetSavingsGoalQuery } from './application/get-savings-goal.query';
import { GoalProgressAlerts } from './application/goal-progress-alerts';
import { ListContributionsQuery } from './application/list-contributions.query';
import { ListSavingsGoalsQuery } from './application/list-savings-goals.query';
import { UnarchiveSavingsGoalUseCase } from './application/unarchive-savings-goal.use-case';
import { UpdateContributionUseCase } from './application/update-contribution.use-case';
import { UpdateSavingsGoalUseCase } from './application/update-savings-goal.use-case';
import { SavingsRepository } from './domain/savings.repository';
import { PrismaSavingsRepository } from './infrastructure/prisma-savings.repository';
import { SavingsGoalsController } from './presentation/savings-goals.controller';

/** Savings goals + contributions (P5). Exports nothing; calls notifications through its barrel. */
@Module({
  imports: [NotificationsModule],
  controllers: [SavingsGoalsController],
  providers: [
    { provide: SavingsRepository, useClass: PrismaSavingsRepository },
    GoalProgressAlerts,
    ContributionRules,
    ListSavingsGoalsQuery,
    GetSavingsGoalQuery,
    ListContributionsQuery,
    CreateSavingsGoalUseCase,
    UpdateSavingsGoalUseCase,
    DeleteSavingsGoalUseCase,
    ArchiveSavingsGoalUseCase,
    UnarchiveSavingsGoalUseCase,
    CreateContributionUseCase,
    UpdateContributionUseCase,
    DeleteContributionUseCase,
  ],
})
export class SavingsModule {}
