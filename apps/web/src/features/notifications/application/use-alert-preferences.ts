import { useQuery } from '@tanstack/react-query';
import { notificationKeys } from '@/features/notifications/application/notification-keys';
import { getAlertPreferences } from '@/features/notifications/infrastructure/notifications-api';

/** My alert preferences (PO #27): both switches are on by default on the server. */
export function useAlertPreferences() {
  return useQuery({ queryKey: notificationKeys.preferences(), queryFn: getAlertPreferences });
}
