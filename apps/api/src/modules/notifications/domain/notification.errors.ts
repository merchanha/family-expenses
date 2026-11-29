import { ApiErrorCode } from '@tandem/shared';
import { NotFoundError } from '../../../common/domain-error';

/** Unknown id, another household's, or addressed to the other partner (404, decision #23). */
export class NotificationNotFoundError extends NotFoundError {
  constructor() {
    super('Notification not found', ApiErrorCode.NOTIFICATION_NOT_FOUND);
  }
}
