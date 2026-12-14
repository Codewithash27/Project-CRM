import { describe, expect, it } from 'vitest'

import { toggle, visibleRows } from './permission-map'

describe('permission map', () => {
  it('turns on View when Add, Edit or Delete is ticked', () => {
    expect([...toggle(new Set(), 'leads.delete', true)].sort()).toEqual(['leads.delete', 'leads.read'])
    expect([...toggle(new Set(), 'templates.manage', true)].sort()).toEqual(['templates.manage', 'templates.read'])
  })

  it('clears the whole row and dependent extras when View is unticked', () => {
    const start = new Set(['leads.read', 'leads.create', 'leads.update', 'leads.work', 'reports.read'])
    expect([...toggle(start, 'leads.read', false)]).toEqual(['reports.read'])
  })

  it('extras switch on their base permission', () => {
    expect([...toggle(new Set(), 'leads.work', true)].sort()).toEqual(['leads.read', 'leads.work'])
  })

  it('shows only rows the user can give or the role already has', () => {
    const rows = visibleRows(new Set(['leads.read']), new Set(['reports.read'])).map((row) => row.id)
    expect(rows).toEqual(['leads', 'reports'])
  })
})
