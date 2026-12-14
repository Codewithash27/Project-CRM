import { describe, expect, it } from 'vitest'

import { homePath, visibleNav, type NavUser } from './nav'

// Permission sets granted to the built-in roles by migration 0020.
const SUPER_ADMIN = [
  'leads.read', 'leads.create', 'leads.update', 'leads.delete', 'leads.assign',
  'users.read', 'users.create', 'users.update', 'users.delete',
  'roles.read', 'roles.create', 'roles.update', 'roles.assign',
  'businesses.read', 'businesses.manage',
  'projects.read', 'projects.create', 'projects.update', 'projects.delete',
  'team.manage', 'pipeline.read', 'pipeline.manage', 'lead_fields.manage',
  'dashboard.read', 'reports.read', 'assistant.use',
]
const BUSINESS_OWNER = [
  'leads.read', 'leads.assign', 'projects.read', 'team.manage', 'pipeline.read', 'pipeline.manage',
  'lead_fields.manage', 'followups.read', 'templates.read', 'templates.manage',
  'dashboard.read', 'reports.read', 'assistant.use', 'roles.read', 'roles.create', 'roles.update',
]
const SALESPERSON = [
  'leads.read', 'leads.create', 'leads.update', 'leads.delete', 'leads.work', 'projects.read',
  'pipeline.read', 'lead_fields.manage', 'reminders.read', 'followups.read',
  'templates.read', 'templates.manage', 'dashboard.read', 'assistant.use',
]

const admin: NavUser = { permissions: SUPER_ADMIN, is_platform_admin: true }
const owner: NavUser = { permissions: BUSINESS_OWNER, is_platform_admin: false }
const rep: NavUser = { permissions: SALESPERSON, is_platform_admin: false }

function ids(user: NavUser) {
  return visibleNav(user).map((item) => item.id)
}

describe('homePath', () => {
  it('sends each user to their working screen, not a shared workspace', () => {
    expect(homePath(admin)).toBe('/app/businesses')
    expect(homePath(owner)).toBe('/app')
    expect(homePath(rep)).toBe('/app/projects')
  })
})

describe('visibleNav', () => {
  it('gives a salesperson their lead menu and hides setup', () => {
    expect(ids(rep)).toEqual(['kpis', 'projects', 'templates', 'reminders', 'leads', 'pipeline', 'followUps'])
  })

  it('gives a business owner the team, their roles and a view of every lead', () => {
    expect(ids(owner)).toEqual([
      'home', 'kpis', 'reports', 'projects', 'roles', 'team', 'templates', 'leads', 'pipeline', 'followUps',
    ])
  })

  it('gives a super admin businesses, reports, projects, users, roles, and team', () => {
    expect(ids(admin)).toEqual(['businesses', 'kpis', 'reports', 'projects', 'users', 'roles', 'team'])
  })

  it('follows permissions for a custom role, not its name', () => {
    expect(ids({ permissions: ['leads.read', 'users.read'], is_platform_admin: false })).toEqual(['users', 'leads'])
  })

  it('never shows platform menus to a business user, even with the key', () => {
    expect(ids({ permissions: ['businesses.read'], is_platform_admin: false })).not.toContain('businesses')
  })

  it('shows nothing when signed out', () => {
    expect(ids(null)).toEqual([])
  })
})
