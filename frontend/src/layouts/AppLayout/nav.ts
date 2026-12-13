import type { SvgIconComponent } from '@mui/icons-material'
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined'
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined'
import SpaceDashboardOutlinedIcon from '@mui/icons-material/SpaceDashboardOutlined'
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined'
import DomainOutlinedIcon from '@mui/icons-material/DomainOutlined'
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined'
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined'
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined'
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined'
import PersonSearchOutlinedIcon from '@mui/icons-material/PersonSearchOutlined'
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined'
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined'
import WorkOutlineOutlinedIcon from '@mui/icons-material/WorkOutlineOutlined'

export const SECTIONS = ['overview', 'sales', 'workspace', 'admin'] as const
export type NavSection = (typeof SECTIONS)[number]

const ROLE_RANK = ['SUPER_ADMIN', 'BUSINESS_OWNER', 'SALESPERSON'] as const

/**
 * platform: only the CRM seller (Super Admin) sees it.
 * business: hidden for the CRM seller, who works across businesses instead.
 */
export type NavAudience = 'platform' | 'business'

export type NavItem = {
  id: string
  path: string
  section: NavSection
  /** Permission key that opens this menu. Menus never depend on role names. */
  permission: string
  audience?: NavAudience
  ready?: boolean
  icon: SvgIconComponent
}

/** What the menu needs to know about the signed-in user. */
export type NavUser = { permissions: readonly string[]; is_platform_admin?: boolean } | null | undefined

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'businesses', path: '/app/businesses', section: 'admin', permission: 'businesses.read', audience: 'platform', ready: true, icon: DomainOutlinedIcon },
  { id: 'home', path: '/app', section: 'overview', permission: 'team.manage', audience: 'business', icon: HomeOutlinedIcon },
  { id: 'kpis', path: '/app/kpis', section: 'overview', permission: 'dashboard.read', ready: true, icon: SpaceDashboardOutlinedIcon },
  { id: 'reports', path: '/app/reports', section: 'overview', permission: 'reports.read', ready: true, icon: AssessmentOutlinedIcon },
  { id: 'projects', path: '/app/projects', section: 'workspace', permission: 'projects.read', ready: true, icon: WorkOutlineOutlinedIcon },
  { id: 'users', path: '/app/users', section: 'admin', permission: 'users.read', ready: true, icon: PeopleAltOutlinedIcon },
  { id: 'roles', path: '/app/roles', section: 'admin', permission: 'roles.read', ready: true, icon: ManageAccountsOutlinedIcon },
  { id: 'team', path: '/app/team', section: 'workspace', permission: 'team.manage', ready: true, icon: GroupsOutlinedIcon },
  { id: 'templates', path: '/app/templates', section: 'workspace', permission: 'templates.read', audience: 'business', ready: true, icon: ChatOutlinedIcon },
  { id: 'reminders', path: '/app/reminders', section: 'sales', permission: 'reminders.read', audience: 'business', ready: true, icon: TodayOutlinedIcon },
  { id: 'leads', path: '/app/leads', section: 'sales', permission: 'leads.read', audience: 'business', ready: true, icon: PersonSearchOutlinedIcon },
  { id: 'pipeline', path: '/app/pipeline', section: 'sales', permission: 'pipeline.read', audience: 'business', ready: true, icon: AccountTreeOutlinedIcon },
  { id: 'followUps', path: '/app/follow-ups', section: 'sales', permission: 'followups.read', audience: 'business', ready: true, icon: TaskAltOutlinedIcon },
]

/** Display label only (sidebar footer). Never used for access. */
export function primaryRole(roles: readonly string[]): string | null {
  return ROLE_RANK.find((role) => roles.includes(role)) ?? roles[0] ?? null
}

export function hasPermission(user: NavUser, key: string): boolean {
  return Boolean(user?.permissions.includes(key))
}

export function visibleNav(user: NavUser): NavItem[] {
  const platform = Boolean(user?.is_platform_admin)
  return NAV_ITEMS.filter((item) => {
    if (item.ready === false) return false
    if (item.audience === 'platform' && !platform) return false
    if (item.audience === 'business' && platform) return false
    return hasPermission(user, item.permission)
  })
}

/** First screen after login / brand click — not a shared Workspace for every role. */
export function homePath(user: NavUser): string {
  if (user?.is_platform_admin) return '/app/businesses'
  if (hasPermission(user, 'team.manage')) return '/app'
  if (hasPermission(user, 'projects.read')) return '/app/projects'
  return visibleNav(user)[0]?.path ?? '/app'
}

export function isNavActive(pathname: string, item: NavItem): boolean {
  if (item.id === 'home') return pathname === '/app' || pathname === '/app/'
  return pathname === item.path || pathname.startsWith(`${item.path}/`)
}
