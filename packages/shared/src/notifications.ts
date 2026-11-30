import { z } from 'zod';
import { isoDateSchema } from './periods';

/**
 * Notifications & alerts (P4, roadmap decisions #22–#31). Every P4 notification is household-wide;
 * read state is PER USER (#22). Titles/descriptions are English snapshots (#29), kept as a fallback;
 * the web renders alerts from the structured `metadata` values in the viewer's language (P7).
 */
export const NOTIFICATIONS_DEFAULT_LIMIT = 20;
export const NOTIFICATIONS_MAX_LIMIT = 50;

/** Budget alert thresholds (#24), on the same rounded 2-dp utilization as the envelope status (#21). */
export const BUDGET_ALERT_THRESHOLDS = [80, 90, 100] as const;
export type BudgetAlertThreshold = (typeof BUDGET_ALERT_THRESHOLDS)[number];
export const budgetAlertThresholdSchema = z.union([z.literal(80), z.literal(90), z.literal(100)]);

/** Goal milestones (#40), on the same half-up 2-dp progressPercent as the goal response. */
export const GOAL_MILESTONES = [25, 50, 75, 100] as const;
export type GoalMilestone = (typeof GOAL_MILESTONES)[number];
export const goalMilestoneSchema = z.union([z.literal(25), z.literal(50), z.literal(75), z.literal(100)]);

export const SpendingIncreaseScope = { CATEGORY: 'CATEGORY', TOTAL: 'TOTAL' } as const;
export type SpendingIncreaseScope = (typeof SpendingIncreaseScope)[keyof typeof SpendingIncreaseScope];
export const spendingIncreaseScopeSchema = z.enum(['CATEGORY', 'TOTAL']);

/** List filter (#28). A type the caller turned off in preferences (#27) returns no items. */
export const NotificationFilter = {
  ALL: 'ALL',
  UNREAD: 'UNREAD',
  BUDGET_THRESHOLD: 'BUDGET_THRESHOLD',
  SPENDING_INCREASE: 'SPENDING_INCREASE',
  GOAL_MILESTONE: 'GOAL_MILESTONE',
} as const;
export type NotificationFilter = (typeof NotificationFilter)[keyof typeof NotificationFilter];
export const notificationFilterSchema = z.enum(['ALL', 'UNREAD', 'BUDGET_THRESHOLD', 'SPENDING_INCREASE', 'GOAL_MILESTONE']);

// ---- Metadata = structured alert values (typed per type; money and % are raw decimal strings) ----

/**
 * P7 (FOR-118): `metadata` carries every value the web needs to render an alert in the viewer's
 * language. Nothing in it is formatted: money and % are raw decimal strings ("85000.00", "85.00"),
 * dates are YYYY-MM-DD, months are numbers.
 *
 * `version` marks structured values. Rows from P7 on have `version: 1` and `currency`. **Rows created
 * before P7 have no `version`: render their stored English `title`/`description` as is (decision #62).**
 * So does a `version` the web doesn't know (a later shape), and PARTNER_ACTIVITY/SYSTEM.
 */
export const NOTIFICATION_VALUES_VERSION = 1 as const;
/** Absent = pre-P7 row (#62). Any positive int is accepted so a newer shape never breaks the list. */
const valuesVersionSchema = z.number().int().positive().optional();
/** ISO 4217; present whenever `version` is (always ARS in the MVP). */
const valuesCurrencySchema = z.string().optional();

/** True when the web can render this alert from its structured values in the viewer's language. */
export const hasStructuredValues = (metadata: { version?: number } | null | undefined): boolean =>
  metadata?.version === NOTIFICATION_VALUES_VERSION;

/** Deep link: /categories?month=YYYY-MM (#30). */
export const budgetThresholdMetadataSchema = z.object({
  version: valuesVersionSchema,
  currency: valuesCurrencySchema,
  categoryId: z.string(),
  categoryName: z.string(),
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  threshold: budgetAlertThresholdSchema,
  /** Rounded 2-dp utilization at alert time, e.g. "92.40". */
  utilization: z.string(),
  spent: z.string(),
  budget: z.string(),
});
export type BudgetThresholdMetadata = z.infer<typeof budgetThresholdMetadataSchema>;

/** Deep link: /progress?month=YYYY-MM (#30). Periods are the #16 equivalent periods. */
export const spendingIncreaseMetadataSchema = z.object({
  version: valuesVersionSchema,
  currency: valuesCurrencySchema,
  scope: spendingIncreaseScopeSchema,
  /** null when scope = TOTAL. */
  categoryId: z.string().nullable(),
  categoryName: z.string().nullable(),
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  current: z.string(),
  previous: z.string(),
  variancePercent: z.string(),
  currentFrom: isoDateSchema,
  currentTo: isoDateSchema,
  previousFrom: isoDateSchema,
  previousTo: isoDateSchema,
});
export type SpendingIncreaseMetadata = z.infer<typeof spendingIncreaseMetadataSchema>;

/** Deep link: /goals (#40). Money and % at alert time. */
export const goalMilestoneMetadataSchema = z.object({
  version: valuesVersionSchema,
  currency: valuesCurrencySchema,
  goalId: z.string(),
  goalName: z.string(),
  milestone: goalMilestoneSchema,
  /** Rounded 2-dp progress, e.g. "76.40" (may exceed 100). */
  progressPercent: z.string(),
  currentAmount: z.string(),
  targetAmount: z.string(),
});
export type GoalMilestoneMetadata = z.infer<typeof goalMilestoneMetadataSchema>;

// ---- Responses ----

const notificationBase = {
  id: z.string(),
  title: z.string(),
  description: z.string(),
  /** Read by the CALLER (per user, #22). */
  isRead: z.boolean(),
  createdAt: z.string().datetime(),
};

export const notificationSchema = z.discriminatedUnion('type', [
  z.object({ ...notificationBase, type: z.literal('BUDGET_THRESHOLD'), metadata: budgetThresholdMetadataSchema }),
  z.object({ ...notificationBase, type: z.literal('SPENDING_INCREASE'), metadata: spendingIncreaseMetadataSchema }),
  z.object({ ...notificationBase, type: z.literal('GOAL_MILESTONE'), metadata: goalMilestoneMetadataSchema }),
  // Not generated yet (#31); kept so the contract doesn't break when they appear.
  z.object({
    ...notificationBase,
    type: z.enum(['PARTNER_ACTIVITY', 'SYSTEM']),
    metadata: z.record(z.unknown()).nullable(),
  }),
]);
export type Notification = z.infer<typeof notificationSchema>;

// ---- Requests ----

/**
 * GET /notifications?filter=&limit=&cursor= → { items, nextCursor }. Sorted createdAt desc, id desc.
 * limit 1–50 (default 20); cursor is opaque (from nextCursor). Invalid cursor → 400 INVALID_CURSOR.
 */
export const listNotificationsQuerySchema = z.object({
  filter: notificationFilterSchema.default('ALL'),
  limit: z.coerce.number().int().min(1).max(NOTIFICATIONS_MAX_LIMIT).default(NOTIFICATIONS_DEFAULT_LIMIT),
  cursor: z.string().min(1).max(200).optional(),
});
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export const notificationListResponseSchema = z.object({
  items: z.array(notificationSchema),
  nextCursor: z.string().nullable(),
});
export type NotificationListResponse = z.infer<typeof notificationListResponseSchema>;

/** GET /notifications/unread-count — unread for the caller, excluding types they turned off. */
export const unreadNotificationCountResponseSchema = z.object({ count: z.number().int().min(0) });
export type UnreadNotificationCountResponse = z.infer<typeof unreadNotificationCountResponseSchema>;

// POST /notifications/:id/read → 204 (idempotent). Unknown / other household → 404 NOTIFICATION_NOT_FOUND.

/** POST /notifications/read-all → { updated } = how many became read for the caller. */
export const markAllNotificationsReadResponseSchema = z.object({ updated: z.number().int().min(0) });
export type MarkAllNotificationsReadResponse = z.infer<typeof markAllNotificationsReadResponseSchema>;

/**
 * GET / PUT /notifications/preferences (#27, #40) — per user, all default true. "Off" hides that type
 * from the caller's list, filters and unread count; it never stops creation. PUT takes all three fields.
 */
export const notificationPreferencesSchema = z.object({
  budgetAlerts: z.boolean(),
  spendingIncreaseAlerts: z.boolean(),
  /** GOAL_MILESTONE (#40). */
  goalAlerts: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
export const updateNotificationPreferencesSchema = notificationPreferencesSchema.strict();
export type UpdateNotificationPreferencesInput = z.infer<typeof updateNotificationPreferencesSchema>;
