import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import {
  createContributionSchema,
  createSavingsGoalSchema,
  updateContributionSchema,
  updateSavingsGoalSchema,
  z,
  type ContributionListResponse,
  type CreateContributionInput,
  type CreateSavingsGoalInput,
  type SavingsGoal,
  type SavingsGoalListResponse,
  type UpdateContributionInput,
  type UpdateSavingsGoalInput,
} from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { CurrentHousehold } from '../../../common/auth/auth.decorators';
import { ZodValidationPipe } from '../../../common/zod-validation.pipe';
import { ArchiveSavingsGoalUseCase } from '../application/archive-savings-goal.use-case';
import { CreateContributionUseCase } from '../application/create-contribution.use-case';
import { CreateSavingsGoalUseCase } from '../application/create-savings-goal.use-case';
import { DeleteContributionUseCase } from '../application/delete-contribution.use-case';
import { DeleteSavingsGoalUseCase } from '../application/delete-savings-goal.use-case';
import { GetSavingsGoalQuery } from '../application/get-savings-goal.query';
import { ListContributionsQuery } from '../application/list-contributions.query';
import { ListSavingsGoalsQuery } from '../application/list-savings-goals.query';
import { UnarchiveSavingsGoalUseCase } from '../application/unarchive-savings-goal.use-case';
import { UpdateContributionUseCase } from '../application/update-contribution.use-case';
import { UpdateSavingsGoalUseCase } from '../application/update-savings-goal.use-case';

const idPipe = () => new ZodValidationPipe(z.string().min(1).max(64));

/** Decision #36. Every write responds with the updated goal so the web never recomputes. */
@Controller('savings-goals')
export class SavingsGoalsController {
  constructor(
    private readonly listGoals: ListSavingsGoalsQuery,
    private readonly getGoal: GetSavingsGoalQuery,
    private readonly listContributions: ListContributionsQuery,
    private readonly createGoal: CreateSavingsGoalUseCase,
    private readonly updateGoal: UpdateSavingsGoalUseCase,
    private readonly deleteGoal: DeleteSavingsGoalUseCase,
    private readonly archiveGoal: ArchiveSavingsGoalUseCase,
    private readonly unarchiveGoal: UnarchiveSavingsGoalUseCase,
    private readonly createContribution: CreateContributionUseCase,
    private readonly updateContribution: UpdateContributionUseCase,
    private readonly deleteContribution: DeleteContributionUseCase,
  ) {}

  @Get()
  list(@CurrentHousehold() ctx: HouseholdContext): Promise<SavingsGoalListResponse> {
    return this.listGoals.execute(ctx);
  }

  @Post()
  async create(
    @CurrentHousehold() ctx: HouseholdContext,
    @Body(new ZodValidationPipe(createSavingsGoalSchema)) body: CreateSavingsGoalInput,
  ): Promise<SavingsGoal> {
    return this.getGoal.execute(ctx, await this.createGoal.execute(ctx, body));
  }

  @Get(':id')
  get(@CurrentHousehold() ctx: HouseholdContext, @Param('id', idPipe()) id: string): Promise<SavingsGoal> {
    return this.getGoal.execute(ctx, id);
  }

  @Patch(':id')
  async update(
    @CurrentHousehold() ctx: HouseholdContext,
    @Param('id', idPipe()) id: string,
    @Body(new ZodValidationPipe(updateSavingsGoalSchema)) body: UpdateSavingsGoalInput,
  ): Promise<SavingsGoal> {
    await this.updateGoal.execute(ctx, id, body);
    return this.getGoal.execute(ctx, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentHousehold() ctx: HouseholdContext, @Param('id', idPipe()) id: string): Promise<void> {
    await this.deleteGoal.execute(ctx, id);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  async archive(@CurrentHousehold() ctx: HouseholdContext, @Param('id', idPipe()) id: string): Promise<SavingsGoal> {
    await this.archiveGoal.execute(ctx, id);
    return this.getGoal.execute(ctx, id);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  async unarchive(@CurrentHousehold() ctx: HouseholdContext, @Param('id', idPipe()) id: string): Promise<SavingsGoal> {
    await this.unarchiveGoal.execute(ctx, id);
    return this.getGoal.execute(ctx, id);
  }

  @Get(':id/contributions')
  contributions(@CurrentHousehold() ctx: HouseholdContext, @Param('id', idPipe()) id: string): Promise<ContributionListResponse> {
    return this.listContributions.execute(ctx, id);
  }

  @Post(':id/contributions')
  async addContribution(
    @CurrentHousehold() ctx: HouseholdContext,
    @Param('id', idPipe()) id: string,
    @Body(new ZodValidationPipe(createContributionSchema)) body: CreateContributionInput,
  ): Promise<SavingsGoal> {
    await this.createContribution.execute(ctx, id, body);
    return this.getGoal.execute(ctx, id);
  }

  @Patch(':id/contributions/:contributionId')
  async editContribution(
    @CurrentHousehold() ctx: HouseholdContext,
    @Param('id', idPipe()) id: string,
    @Param('contributionId', idPipe()) contributionId: string,
    @Body(new ZodValidationPipe(updateContributionSchema)) body: UpdateContributionInput,
  ): Promise<SavingsGoal> {
    await this.updateContribution.execute(ctx, id, contributionId, body);
    return this.getGoal.execute(ctx, id);
  }

  @Delete(':id/contributions/:contributionId')
  @HttpCode(HttpStatus.OK)
  async removeContribution(
    @CurrentHousehold() ctx: HouseholdContext,
    @Param('id', idPipe()) id: string,
    @Param('contributionId', idPipe()) contributionId: string,
  ): Promise<SavingsGoal> {
    await this.deleteContribution.execute(ctx, id, contributionId);
    return this.getGoal.execute(ctx, id);
  }
}
