/**
 * Roles screen: friendly menu ticks and the capability matrix, both read from
 * permission keys (never from role names). A full permission map comes in Phase 2.
 */
import type { RolePublic } from '../auth/types'

/** Menus a custom business role can be given. */
export const CUSTOM_ROLE_MENUS = ['Projects', 'Leads', 'Pipeline', 'Reminders', 'Follow-ups', 'Templates', 'KPIs'] as const
export type CustomRoleMenu = (typeof CUSTOM_ROLE_MENUS)[number]

/** Default ticks for a new custom role: a salesperson-style lead worker. */
export const DEFAULT_CUSTOM_MENUS: CustomRoleMenu[] = ['Projects', 'Leads', 'Pipeline', 'Reminders', 'Follow-ups', 'Templates', 'KPIs']

/** Map a friendly menu tick to API permission keys when creating a custom role. */
export const MENU_TO_PERMISSIONS: Record<CustomRoleMenu, string[]> = {
  Projects: ['projects.read'],
  Leads: ['leads.read', 'leads.create', 'leads.update', 'leads.work', 'projects.read'],
  Pipeline: ['pipeline.read', 'leads.read', 'leads.update'],
  Reminders: ['reminders.read', 'leads.read'],
  'Follow-ups': ['followups.read', 'leads.read'],
  Templates: ['templates.read', 'templates.manage'],
  KPIs: ['dashboard.read'],
}

export function permissionsFromMenus(menus: readonly CustomRoleMenu[]): string[] {
  const keys = new Set<string>()
  for (const menu of menus) {
    for (const key of MENU_TO_PERMISSIONS[menu]) keys.add(key)
  }
  return [...keys]
}

export const MATRIX_COLUMNS = [
  'Businesses',
  'Create businesses',
  'Users',
  'Create users',
  'Roles',
  'Create roles',
  'Home',
  'Projects',
  'Team',
  'Leads',
  'Pipeline',
  'Reminders',
  'Templates',
  'Follow-ups',
  'KPIs',
  'Reports',
  'Import',
  'Create projects',
  'Assign projects',
  'Assign salespeople',
] as const

export type MatrixColumn = (typeof MATRIX_COLUMNS)[number]

/** platform: only the CRM seller. business: only roles inside a business. */
const COLUMNS: Record<MatrixColumn, { key: string; audience?: 'platform' | 'business' }> = {
  Businesses: { key: 'businesses.read', audience: 'platform' },
  'Create businesses': { key: 'businesses.manage', audience: 'platform' },
  Users: { key: 'users.read' },
  'Create users': { key: 'users.create' },
  Roles: { key: 'roles.read' },
  'Create roles': { key: 'roles.create' },
  Home: { key: 'team.manage', audience: 'business' },
  Projects: { key: 'projects.read' },
  Team: { key: 'team.manage' },
  Leads: { key: 'leads.read', audience: 'business' },
  Pipeline: { key: 'pipeline.read', audience: 'business' },
  Reminders: { key: 'reminders.read', audience: 'business' },
  Templates: { key: 'templates.read', audience: 'business' },
  'Follow-ups': { key: 'followups.read', audience: 'business' },
  KPIs: { key: 'dashboard.read' },
  Reports: { key: 'reports.read' },
  Import: { key: 'leads.create', audience: 'business' },
  'Create projects': { key: 'projects.create' },
  'Assign projects': { key: 'team.manage' },
  'Assign salespeople': { key: 'team.manage', audience: 'business' },
}

export function isPlatformRole(role: Pick<RolePublic, 'name' | 'company_id'>): boolean {
  return role.name === 'SUPER_ADMIN' && !role.company_id
}

export type CellValue = { yes: boolean; note?: string }

export function matrixCell(role: RolePublic, column: MatrixColumn): CellValue {
  const keys = new Set(role.permissions.map((item) => item.key))
  const { key, audience } = COLUMNS[column]
  const platform = isPlatformRole(role)
  if ((audience === 'platform' && !platform) || (audience === 'business' && platform)) return { yes: false }
  const yes = keys.has(key)
  if (yes && (column === 'Leads' || column === 'Pipeline') && !keys.has('leads.update')) {
    return { yes: true, note: 'View only' }
  }
  return { yes }
}

/** How many matrix pages a role opens (shown under the role name). */
export function pageCount(role: RolePublic): number {
  return MATRIX_COLUMNS.filter((column) => !column.startsWith('Create') && !column.startsWith('Assign') && column !== 'Import')
    .filter((column) => matrixCell(role, column).yes).length
}
