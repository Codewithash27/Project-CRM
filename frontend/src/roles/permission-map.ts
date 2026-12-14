/**
 * Permission mapping grid: modules × View / Add / Edit / Delete, read from permission keys.
 * "Manage" style keys (one key for add, edit and delete) sit in the Edit column.
 */

export const ACTIONS = ['view', 'add', 'edit', 'delete'] as const
export type Action = (typeof ACTIONS)[number]

export type ModuleRow = {
  id: string
  label: string
  hint?: string
} & Partial<Record<Action, string>>

export const MODULES: ModuleRow[] = [
  { id: 'leads', label: 'Leads', view: 'leads.read', add: 'leads.create', edit: 'leads.update', delete: 'leads.delete' },
  { id: 'projects', label: 'Projects', view: 'projects.read', add: 'projects.create', edit: 'projects.update', delete: 'projects.delete' },
  { id: 'pipeline', label: 'Pipeline', hint: 'Edit = add, rename and remove stages', view: 'pipeline.read', edit: 'pipeline.manage' },
  { id: 'templates', label: 'Templates', hint: 'Edit = add, change and remove templates', view: 'templates.read', edit: 'templates.manage' },
  { id: 'fields', label: 'Lead fields', hint: 'Custom fields on a lead', edit: 'lead_fields.manage' },
  { id: 'reminders', label: 'Reminders', view: 'reminders.read' },
  { id: 'followups', label: 'Follow-ups', view: 'followups.read' },
  { id: 'dashboard', label: 'KPIs', view: 'dashboard.read' },
  { id: 'reports', label: 'Reports', view: 'reports.read' },
  { id: 'team', label: 'Team', hint: 'Add people and assign them to projects', edit: 'team.manage' },
  { id: 'roles', label: 'Roles', view: 'roles.read', add: 'roles.create', edit: 'roles.update' },
  { id: 'users', label: 'Users', view: 'users.read', add: 'users.create', edit: 'users.update', delete: 'users.delete' },
  { id: 'assistant', label: 'AI assistant', view: 'assistant.use' },
]

/** Single on/off abilities that are not a View/Add/Edit/Delete of a page. */
export const EXTRAS: { key: string; label: string; hint: string; needs: string }[] = [
  { key: 'leads.work', label: 'Can own leads', hint: 'Shows up as a salesperson; leads can be given to them', needs: 'leads.read' },
  { key: 'leads.assign', label: 'Can assign leads', hint: 'Give a lead to another person', needs: 'leads.read' },
]

export const ALL_GRID_KEYS: string[] = [
  ...MODULES.flatMap((row) => ACTIONS.map((action) => row[action]).filter((key): key is string => Boolean(key))),
  ...EXTRAS.map((extra) => extra.key),
]

/** Rows worth showing: the ones where the role holds something or the actor can grant something. */
export function visibleRows(grantable: ReadonlySet<string>, held: ReadonlySet<string>): ModuleRow[] {
  return MODULES.filter((row) =>
    ACTIONS.some((action) => {
      const key = row[action]
      return key ? grantable.has(key) || held.has(key) : false
    }),
  )
}

/**
 * Tick or untick one box and keep the set sensible:
 * Add/Edit/Delete need View; untick View clears the row; extras need their base key.
 */
export function toggle(keys: ReadonlySet<string>, key: string, on: boolean): Set<string> {
  const next = new Set(keys)
  const row = MODULES.find((item) => ACTIONS.some((action) => item[action] === key))
  if (on) {
    next.add(key)
    if (row?.view && row.view !== key) next.add(row.view)
    const extra = EXTRAS.find((item) => item.key === key)
    if (extra) next.add(extra.needs)
    return next
  }
  next.delete(key)
  if (row?.view === key) {
    for (const action of ACTIONS) {
      const other = row[action]
      if (other) next.delete(other)
    }
    for (const extra of EXTRAS) if (extra.needs === key) next.delete(extra.key)
  }
  return next
}
