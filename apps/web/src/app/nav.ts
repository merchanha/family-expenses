import {
  ArrowLeftRight,
  Bell,
  LayoutDashboard,
  PieChart,
  PiggyBank,
  Settings,
  Sparkles,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { common } from '@/lib/i18n/locales/es/common';

/** Key under `common:nav` (label and header title are translated where rendered). */
export type NavLabelKey = keyof typeof common.nav;

export interface NavItem {
  label: NavLabelKey;
  /** Page title shown in the header. */
  title: NavLabelKey;
  to: string;
  icon: LucideIcon;
  /** Small pill rendered next to the label (design: "AI"). */
  badge?: NavLabelKey;
  /** Page is scoped to a month: the header shows the month picker (`?month=`). */
  monthScoped?: boolean;
  /** Shows my unread notifications count (P4, PO #30). */
  unreadCount?: boolean;
  /** Shown only when the AI feature flag is on (PO #45). */
  requiresAi?: boolean;
}

/** Sidebar navigation — order & labels from design/main_dashboard; routes from roadmap §3. */
export const NAV_ITEMS: NavItem[] = [
  { label: 'dashboard', title: 'dashboard', to: '/dashboard', icon: LayoutDashboard, monthScoped: true },
  { label: 'transactions', title: 'transactions', to: '/transactions', icon: ArrowLeftRight, monthScoped: true },
  { label: 'categories', title: 'categories', to: '/categories', icon: PieChart, monthScoped: true },
  { label: 'progress', title: 'progress', to: '/progress', icon: TrendingUp, monthScoped: true },
  { label: 'goals', title: 'goals', to: '/goals', icon: PiggyBank },
  { label: 'insights', title: 'insights', to: '/insights', icon: Sparkles, badge: 'insightsBadge', monthScoped: true, requiresAi: true },
  { label: 'notifications', title: 'notificationsTitle', to: '/notifications', icon: Bell, unreadCount: true },
  { label: 'settings', title: 'settings', to: '/settings', icon: Settings },
];
