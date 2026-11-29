/**
 * Opaque keyset cursor for the newest-first list: (createdAt, id) of the last item, as
 * base64url of "ISO createdAt|id". Clients pass it back untouched.
 */
export interface NotificationCursor {
  createdAt: Date;
  id: string;
}

export const encodeNotificationCursor = (c: NotificationCursor): string =>
  Buffer.from(`${c.createdAt.toISOString()}|${c.id}`, 'utf8').toString('base64url');

/** null when the cursor is malformed. */
export function decodeNotificationCursor(raw: string): NotificationCursor | null {
  const parts = Buffer.from(raw, 'base64url').toString('utf8').split('|');
  if (parts.length !== 2) return null;
  const [createdAtIso, id] = parts;
  const createdAt = new Date(createdAtIso);
  if (Number.isNaN(createdAt.getTime()) || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  return { createdAt, id };
}
