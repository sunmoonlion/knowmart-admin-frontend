import { rolesForPage } from './staff-access'
import {
  BadgeCheck,
  ClipboardCheck,
  Flag,
  Gauge,
  Receipt,
  ScrollText,
  Settings,
  Store,
  type LucideIcon,
} from 'lucide-react'

export type AdminNavigationItem = {
  key: string
  path: string
  labelKey:
    | 'dashboard'
    | 'settings'
    | 'marketListings'
    | 'marketQualifications'
    | 'marketReports'
    | 'marketRules'
    | 'marketTrades'
    | 'marketShops'
  icon: LucideIcon
  requiredRoles?: readonly string[]
  pinned?: boolean
}

export const adminNavigation: readonly AdminNavigationItem[] = [
  {
    key: 'dashboard',
    path: '/dashboard',
    labelKey: 'dashboard',
    icon: Gauge,
    pinned: true,
  },
  {
    key: 'market-qualifications',
    path: '/market/qualifications',
    labelKey: 'marketQualifications',
    icon: BadgeCheck,
    requiredRoles: rolesForPage('market-qualifications'),
  },
  {
    key: 'market-listings',
    path: '/market/listings',
    labelKey: 'marketListings',
    icon: ClipboardCheck,
    requiredRoles: rolesForPage('market-listings'),
  },
  {
    key: 'market-trades',
    path: '/market/trades',
    labelKey: 'marketTrades',
    icon: Receipt,
    requiredRoles: rolesForPage('market-trades'),
  },
  {
    key: 'market-reports',
    path: '/market/reports',
    labelKey: 'marketReports',
    icon: Flag,
    requiredRoles: rolesForPage('market-reports'),
  },
  {
    key: 'market-shops',
    path: '/market/shops',
    labelKey: 'marketShops',
    icon: Store,
    requiredRoles: rolesForPage('market-shops'),
  },
  {
    key: 'market-rules',
    path: '/market/rules',
    labelKey: 'marketRules',
    icon: ScrollText,
    requiredRoles: rolesForPage('market-rules'),
  },
  {
    key: 'settings',
    path: '/settings',
    labelKey: 'settings',
    icon: Settings,
  },
]

export function filterNavigationByRoles(
  roles: readonly string[],
  items: readonly AdminNavigationItem[] = adminNavigation,
) {
  const roleSet = new Set(roles.length === 1 ? roles : [])
  return items.filter(
    (item) => !item.requiredRoles || item.requiredRoles.some((role) => roleSet.has(role)),
  )
}

export function findNavigationItem(pathname: string) {
  const pathWithoutLocale = pathname.replace(/^\/(?:en|zh-CN)(?=\/|$)/, '') || '/'
  return adminNavigation.find(
    (item) =>
      pathWithoutLocale === item.path ||
      (item.path !== '/dashboard' && pathWithoutLocale.startsWith(`${item.path}/`)),
  )
}
