import { ApiErrorCode } from '@tandem/shared';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../common/domain-error';

/** Unknown goal or another household's (same answer, so existence is not revealed). */
export class SavingsGoalNotFoundError extends NotFoundError {
  constructor() {
    super('Savings goal not found', ApiErrorCode.SAVINGS_GOAL_NOT_FOUND);
  }
}

export class ContributionNotFoundError extends NotFoundError {
  constructor() {
    super('Contribution not found', ApiErrorCode.CONTRIBUTION_NOT_FOUND);
  }
}

/** Decision #34: contributions are financial history. */
export class SavingsGoalHasContributionsError extends ConflictError {
  constructor() {
    super('This goal has contributions; archive it instead', ApiErrorCode.SAVINGS_GOAL_HAS_CONTRIBUTIONS);
  }
}

/** Decision #35: contributions of an archived goal are read-only. */
export class SavingsGoalArchivedError extends BusinessRuleError {
  constructor() {
    super('This goal is archived; unarchive it to change its contributions', ApiErrorCode.SAVINGS_GOAL_ARCHIVED);
  }
}

export class ContributionDateInFutureError extends BusinessRuleError {
  constructor() {
    super('The contribution date cannot be in the future', ApiErrorCode.CONTRIBUTION_DATE_IN_FUTURE);
  }
}

export class ContributorNotMemberError extends BusinessRuleError {
  constructor() {
    super('The contributor must be a member of this household', ApiErrorCode.CONTRIBUTOR_NOT_MEMBER);
  }
}
