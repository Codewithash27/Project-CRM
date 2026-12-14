import { Box, Button, Checkbox, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import { FormEvent, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { RolePublic } from '../../auth/types'
import { roleLabel } from '../../access/role-label'
import { messageForError } from '../../auth/validation/errors'
import { api } from '../../services/api/client'
import { ACTIONS, EXTRAS, type Action, toggle, visibleRows } from '../permission-map'

const ACTION_LABEL: Record<Action, string> = { view: 'View', add: 'Add', edit: 'Edit', delete: 'Delete' }
type Scope = 'own' | 'team' | 'all'

type Props = {
  /** The role to edit or view; null = create a new custom role. */
  role: RolePublic | null
  /** Permissions the signed-in user may put in a business role. */
  grantable: ReadonlySet<string>
  /** Starting ticks for a new role (e.g. a copy of Salesperson). */
  startKeys?: readonly string[]
  /** Platform admin creating a role picks the business. */
  businesses?: { id: string; name: string }[]
  /** View only (built-in roles, or no roles.update). */
  readOnly?: boolean
  onSaved: (role: RolePublic) => void
}

export function RoleEditor({ role, grantable, startKeys = [], businesses, readOnly: viewOnly = false, onSaved }: Props) {
  const { t } = useTranslation(['access', 'common'])
  const creating = role === null
  const readOnly = viewOnly || Boolean(role?.is_system)
  const [name, setName] = useState('')
  const [businessId, setBusinessId] = useState('')
  const [scope, setScope] = useState<Scope>(role?.data_scope ?? 'own')
  const [keys, setKeys] = useState<Set<string>>(
    () => new Set(role ? role.permissions.map((item) => item.key) : startKeys.filter((key) => grantable.has(key))),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const rows = useMemo(() => visibleRows(grantable, keys), [grantable, keys])
  const extras = EXTRAS.filter((extra) => grantable.has(extra.key) || keys.has(extra.key))

  function canTick(key: string) {
    return !readOnly && !saving && (grantable.has(key) || keys.has(key))
  }

  function onToggle(key: string, on: boolean) {
    setKeys((current) => toggle(current, key, on))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (readOnly) return
    if (creating && name.trim().length < 2) {
      setError(t('access:roleNameRequired'))
      return
    }
    if (keys.size === 0) {
      setError(t('access:tickOneMenu'))
      return
    }
    if (creating && businesses && !businessId) {
      setError(t('access:chooseBusiness'))
      return
    }
    setSaving(true)
    setError('')
    try {
      const permissions = [...keys]
      const result = creating
        ? await api.post<RolePublic>('/api/v1/roles', {
            name: name.trim(),
            description: 'Custom role',
            permissions,
            data_scope: scope,
            ...(businesses ? { company_id: businessId } : {}),
          })
        : await api.patch<RolePublic>(`/api/v1/roles/${role.id}/permissions`, { permissions, data_scope: scope })
      onSaved(result.data)
    } catch (requestError) {
      setError(messageForError(requestError, t))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Box component="form" onSubmit={(event) => void onSubmit(event)}>
      <Typography sx={{ fontWeight: 600, mb: 0.5 }}>
        {creating ? t('access:createRole') : roleLabel(role.name, t)}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {role?.is_system
          ? 'Built-in role. You can see what it can do; to change it, create a custom role.'
          : readOnly
            ? 'What this role can do.'
          : 'Tick what this role can do. Add, Edit and Delete also turn on View.'}
      </Typography>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        {creating ? (
          <TextField
            size="small"
            label={t('access:roleName')}
            value={name}
            required
            placeholder="Telecaller"
            disabled={saving}
            onChange={(event) => setName(event.target.value)}
            sx={{ minWidth: 220 }}
          />
        ) : null}
        {creating && businesses ? (
          <TextField
            select
            size="small"
            label={t('access:roleBusiness')}
            value={businessId}
            required
            disabled={saving}
            onChange={(event) => setBusinessId(event.target.value)}
            sx={{ minWidth: 260 }}
          >
            {businesses.map((item) => (
              <MenuItem key={item.id} value={item.id}>
                {item.name}
              </MenuItem>
            ))}
          </TextField>
        ) : null}
        <TextField
          select
          size="small"
          label="Sees leads"
          value={scope}
          disabled={readOnly || saving}
          onChange={(event) => setScope(event.target.value as Scope)}
          sx={{ minWidth: 220 }}
        >
          <MenuItem value="own">Only their own</MenuItem>
          {scope === 'team' ? <MenuItem value="team">Their team</MenuItem> : null}
          <MenuItem value="all">Everyone in the business</MenuItem>
        </TextField>
      </Stack>

      <Box sx={{ overflowX: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: '12px', mb: 2 }}>
        <Table size="small" aria-label="Permission map" sx={{ minWidth: 520, '& .MuiTableCell-root': { borderBottom: 'none' } }}>
          <TableHead>
            <TableRow sx={{ bgcolor: 'rgba(120,150,255,0.03)' }}>
              <TableCell>Module</TableCell>
              {ACTIONS.map((action) => (
                <TableCell key={action} align="center">
                  {ACTION_LABEL[action]}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} hover>
                <TableCell>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{row.label}</Typography>
                  {row.hint ? <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{row.hint}</Typography> : null}
                </TableCell>
                {ACTIONS.map((action) => {
                  const key = row[action]
                  if (!key) return <TableCell key={action} />
                  const allowed = canTick(key)
                  const box = (
                    <span>
                      <Checkbox
                        size="small"
                        checked={keys.has(key)}
                        disabled={!allowed}
                        inputProps={{ 'aria-label': `${row.label} ${ACTION_LABEL[action]}` }}
                        onChange={(event) => onToggle(key, event.target.checked)}
                      />
                    </span>
                  )
                  return (
                    <TableCell key={action} align="center">
                      {!readOnly && !grantable.has(key) ? <Tooltip title="You cannot give this">{box}</Tooltip> : box}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
            {extras.map((extra) => (
              <TableRow key={extra.key} hover>
                <TableCell>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{extra.label}</Typography>
                  <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{extra.hint}</Typography>
                </TableCell>
                <TableCell align="center">
                  <Checkbox
                    size="small"
                    checked={keys.has(extra.key)}
                    disabled={!canTick(extra.key)}
                    inputProps={{ 'aria-label': extra.label }}
                    onChange={(event) => onToggle(extra.key, event.target.checked)}
                  />
                </TableCell>
                <TableCell colSpan={3} />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>

      {error ? (
        <Typography color="error" variant="body2" sx={{ mb: 1.5 }}>
          {error}
        </Typography>
      ) : null}

      {readOnly ? null : (
        <Button type="submit" variant="contained" disabled={saving} startIcon={<CheckRoundedIcon />}>
          {saving ? t('common:loading') : creating ? t('access:createRole') : t('common:save')}
        </Button>
      )}
    </Box>
  )
}
