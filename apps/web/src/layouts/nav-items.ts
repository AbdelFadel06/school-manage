import {
  Building2,
  CalendarCheck,
  CalendarRange,
  ClipboardList,
  FileText,
  GraduationCap,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  MessageSquare,
  School,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { AuthUser } from '@ecole/shared';
import type { Permission } from '@ecole/shared/permissions';

export interface NavItem {
  to: string;
  labelKey: string;
  /** Libellé court pour la barre du bas (mobile). */
  shortLabelKey?: string;
  icon: LucideIcon;
  /** Visible si le rôle a au moins une de ces permissions. */
  anyOf: Permission[];
  group: 'main' | 'admin';
}

/** Sous-pages du paramétrage, chacune avec sa permission. */
export const SETTINGS_ITEMS: NavItem[] = [
  {
    to: '/parametres/etablissement',
    labelKey: 'settings.school',
    icon: Building2,
    anyOf: ['school.manage'],
    group: 'admin',
  },
  {
    to: '/parametres/annee',
    labelKey: 'settings.year',
    icon: CalendarRange,
    anyOf: ['year.manage'],
    group: 'admin',
  },
  {
    to: '/parametres/classes',
    labelKey: 'settings.classes',
    icon: Layers,
    anyOf: ['classes.manage'],
    group: 'admin',
  },
  {
    to: '/parametres/utilisateurs',
    labelKey: 'settings.users',
    icon: Users,
    anyOf: ['users.manage'],
    group: 'admin',
  },
  {
    to: '/parametres/roles',
    labelKey: 'settings.roles',
    icon: KeyRound,
    anyOf: ['roles.manage'],
    group: 'admin',
  },
  {
    to: '/parametres/journal',
    labelKey: 'settings.audit',
    icon: History,
    anyOf: ['audit.view'],
    group: 'admin',
  },
];

export const DASHBOARD_PERMISSIONS: Permission[] = [
  'dashboard.finance',
  'dashboard.pedagogy',
  'school.manage',
];

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    labelKey: 'nav.dashboard',
    shortLabelKey: 'nav.dashboardShort',
    icon: LayoutDashboard,
    anyOf: DASHBOARD_PERMISSIONS,
    group: 'main',
  },
  {
    to: '/eleves',
    labelKey: 'nav.students',
    icon: GraduationCap,
    anyOf: ['students.view'],
    group: 'main',
  },
  {
    to: '/notes',
    labelKey: 'nav.grades',
    icon: ClipboardList,
    anyOf: ['grades.view.assigned'],
    group: 'main',
  },
  {
    to: '/paiements',
    labelKey: 'nav.payments',
    icon: Wallet,
    anyOf: ['payments.view'],
    group: 'main',
  },
  {
    to: '/presences',
    labelKey: 'nav.attendance',
    icon: CalendarCheck,
    anyOf: ['attendance.take.assigned', 'attendance.view'],
    group: 'main',
  },
  {
    to: '/bulletins',
    labelKey: 'nav.reportCards',
    icon: FileText,
    anyOf: ['reportCards.generate'],
    group: 'main',
  },
  {
    to: '/messages',
    labelKey: 'nav.messages',
    icon: MessageSquare,
    anyOf: ['messages.history'],
    group: 'main',
  },
  {
    to: '/parametres',
    labelKey: 'nav.settings',
    icon: Settings,
    anyOf: SETTINGS_ITEMS.flatMap((i) => i.anyOf),
    group: 'admin',
  },
];

const PLATFORM_ITEMS: NavItem[] = [
  { to: '/plateforme', labelKey: 'nav.platform', icon: School, anyOf: [], group: 'admin' },
  {
    to: '/plateforme/journal',
    labelKey: 'nav.platformAudit',
    icon: History,
    anyOf: [],
    group: 'admin',
  },
];

export const canSee = (user: AuthUser, item: NavItem) =>
  item.anyOf.some((p) => user.permissions.includes(p));

export function navFor(user: AuthUser): NavItem[] {
  const items = user.school ? NAV_ITEMS.filter((item) => canSee(user, item)) : [];
  return user.isPlatformAdmin ? [...items, ...PLATFORM_ITEMS] : items;
}

/** Première page accessible (ex. l'enseignant arrive sur ses notes). */
export function homePathFor(user: AuthUser): string {
  return navFor(user)[0]?.to ?? '/';
}

/** Mobile : 4 entrées dans la barre du bas, le reste dans « Plus ». */
export const MOBILE_BAR_SIZE = 4;
export function splitMobileNav(user: AuthUser): { bar: NavItem[]; more: NavItem[] } {
  const items = navFor(user);
  if (items.length <= MOBILE_BAR_SIZE + 1) return { bar: items, more: [] };
  return { bar: items.slice(0, MOBILE_BAR_SIZE), more: items.slice(MOBILE_BAR_SIZE) };
}
