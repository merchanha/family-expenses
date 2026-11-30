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

export interface NavItem {
  label: string;
  /** Page title shown in the header. */
  title: string;
  to: string;
  icon: LucideIcon;
  /** Small pill rendered next to the label (design: "AI"). */
  badge?: string;
  /** Page is scoped to a month: the header shows the month picker (`?month=`). */
  monthScoped?: boolean;
  /** Shows my unread notifications count (P4, PO #30). */
  unreadCount?: boolean;
  /** Shown only when the AI feature flag is on (PO #45). */
  requiresAi?: boolean;
}

/** Sidebar navigation — order & labels from design/main_dashboard; routes from roadmap §3. */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', title: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, monthScoped: true },
  { label: 'Transactions', title: 'Transactions', to: '/transactions', icon: ArrowLeftRight, monthScoped: true },
  { label: 'Categories & Budgets', title: 'Categories & Budgets', to: '/categories', icon: PieChart, monthScoped: true },
  { label: 'Financial Progress', title: 'Financial Progress', to: '/progress', icon: TrendingUp, monthScoped: true },
  { label: 'Savings Goals', title: 'Savings Goals', to: '/goals', icon: PiggyBank },
  { label: 'AI Insights', title: 'AI Insights', to: '/insights', icon: Sparkles, badge: 'AI', monthScoped: true, requiresAi: true },
  { label: 'Notifications', title: 'Notifications & Alerts', to: '/notifications', icon: Bell, unreadCount: true },
  { label: 'Settings & Household', title: 'Settings & Household', to: '/settings', icon: Settings },
];
