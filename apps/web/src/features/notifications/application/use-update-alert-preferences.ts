import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { NotificationPreferences } from '@tandem/shared';
import { notificationKeys } from '@/features/notifications/application/notification-keys';
import { updateAlertPreferences } from '@/features/notifications/infrastructure/notifications-api';

/**
 * Saves my alert preferences. Turning a type off hides it from my list and unread count (PO #27),
 * so both refresh; the saved preferences replace the cached ones.
 */
export function useUpdateAlertPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: NotificationPreferences) => updateAlertPreferences(input),
    onSuccess: (saved) => {
      queryClient.setQueryData(notificationKeys.preferences(), saved);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: notificationKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: notificationKeys.unreadCount() }),
      ]);
    },
  });
}
