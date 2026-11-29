import { useSearchParams } from 'react-router-dom';
import { notificationFilterSchema, type NotificationFilter } from '@tandem/shared';

/** The selected chip lives in the URL (`?filter=UNREAD`) so refresh and back/forward keep it. */
export function useNotificationFilter(): [NotificationFilter, (next: NotificationFilter) => void] {
  const [params, setParams] = useSearchParams();
  const parsed = notificationFilterSchema.safeParse(params.get('filter'));
  const filter: NotificationFilter = parsed.success ? parsed.data : 'ALL';

  const setFilter = (next: NotificationFilter) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next === 'ALL') p.delete('filter');
        else p.set('filter', next);
        return p;
      },
      { replace: true },
    );

  return [filter, setFilter];
}
