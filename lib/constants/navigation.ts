import {
  LayoutDashboard,
  Wallet,
  ArrowRightLeft,
  BarChart3,
  PieChart,
  TrendingUp,
  CalendarRange,
  Trophy,
  Flame,
  PiggyBank,
  Bot,
  Settings,
} from 'lucide-react';
import type { EmblemPage } from '@/lib/constants/themeCostume';

export type NavItem = {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  /** The page's emblem in a costume theme: its icon in the navigation (DESIGN.md → The Costume Rule). */
  emblem: EmblemPage;
};

// Primary routes — shown in Sidebar (top group) and BottomNavigation main tabs.
export const primaryNav: NavItem[] = [
  { name: 'Panoramica', href: '/dashboard',          icon: LayoutDashboard, emblem: 'panoramica' },
  { name: 'Patrimonio', href: '/dashboard/assets',   icon: Wallet, emblem: 'patrimonio' },
  { name: 'Cashflow',   href: '/dashboard/cashflow', icon: ArrowRightLeft, emblem: 'cashflow' },
];

// Analysis routes — Sidebar "Analisi" group and SecondaryMenuDrawer.
export const analysisNav: NavItem[] = [
  { name: 'Analisi',      href: '/dashboard/analisi',      icon: BarChart3, emblem: 'analisi' },
  { name: 'Rendimenti',   href: '/dashboard/performance',  icon: TrendingUp, emblem: 'rendimenti' },
  { name: 'Storico',      href: '/dashboard/history',      icon: CalendarRange, emblem: 'storico' },
  { name: 'Hall of Fame', href: '/dashboard/hall-of-fame', icon: Trophy, emblem: 'hall-of-fame' },
];

// Planning routes — Sidebar "Pianificazione" group and SecondaryMenuDrawer.
// Allocazione is here (not Analisi) because it has action chips — it's a rebalancing
// tool, not a read-only stat view.
export const planningNav: NavItem[] = [
  { name: 'Allocazione',        href: '/dashboard/allocation',       icon: PieChart, emblem: 'allocazione' },
  { name: 'FIRE e Simulazioni', href: '/dashboard/fire-simulations', icon: Flame, emblem: 'fire' },
  { name: 'Previdenza',         href: '/dashboard/pension',          icon: PiggyBank, emblem: 'previdenza' },
];

// The AI assistant — a plain route after the planning group in Sidebar and
// SecondaryMenuDrawer (no banner: the chrome stays achromatic). Gated at render by
// NEXT_PUBLIC_ASSISTANT_AI_ENABLED, which is why it is not part of a group array.
export const assistantNavItem: NavItem = {
  name: 'Assistente AI',
  href: '/dashboard/assistant',
  icon: Bot,
  emblem: 'assistente',
};

// Impostazioni — the account menus and the tablet rail, never a group: one constant for its three sites.
export const settingsNavItem: NavItem = {
  name: 'Impostazioni',
  href: '/dashboard/settings',
  icon: Settings,
  emblem: 'impostazioni',
};

// All secondary hrefs — used by BottomNavigation to determine "Altro" active state.
export const secondaryHrefs: string[] = [
  ...analysisNav.map((i) => i.href),
  ...planningNav.map((i) => i.href),
  assistantNavItem.href,
  settingsNavItem.href,
];
