import { Alert, Box, Collapse, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { RolePublic } from '../../auth/types'
import { roleLabel } from '../../access/role-label'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { DeleteIconButton } from '../../components/common/DeleteIconButton'
import { ErrorAlert } from '../../components/common/ErrorAlert'
import { LoadingScreen } from '../../components/common/LoadingScreen'
import { messageForError } from '../../auth/validation/errors'
import { api } from '../../services/api/client'
import { useAuth } from '../../store/auth-context'
import { MATRIX_COLUMNS, matrixCell, pageCount } from '../role-menus'
import { RoleEditor } from '../components/RoleEditor'
import { ActionIcon } from '../../components/common/DataTable'
import { NameAvatar, PageTitle } from '../../components/common/ui'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'

/** null = closed; 'new' = create a role; a role = edit it (or view it when built-in). */
type Panel = null | 'new' | RolePublic

export function RolesPage() {
  const { t } = useTranslation(['access', 'common'])
  const { user, refreshUser } = useAuth()
  const isPlatform = Boolean(user?.is_platform_admin)
  const canCreate = Boolean(user?.permissions.includes('roles.create'))
  const canUpdate = Boolean(user?.permissions.includes('roles.update'))
  const [panel, setPanel] = useState<Panel>(null)
  const [roles, setRoles] = useState<RolePublic[]>([])
  const [grantable, setGrantable] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<RolePublic | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // A custom role belongs to one business; the platform admin picks which.
  const [businesses, setBusinesses] = useState<{ id: string; name: string }[]>([])

  const load = useCallback(async () => {
    setError('')
    try {
      const [, roleResult, grantResult] = await Promise.all([
        refreshUser(),
        api.get<RolePublic[]>('/api/v1/roles'),
        api.get<string[]>('/api/v1/roles/grantable'),
      ])
      setRoles(roleResult.data)
      setGrantable(new Set(grantResult.data))
      if (isPlatform) {
        const businessResult = await api.get<{ items: { id: string; name: string }[] }>('/api/v1/businesses')
        setBusinesses(businessResult.data.items.map((item) => ({ id: item.id, name: item.name })))
      }
    } catch (requestError) {
      setError(messageForError(requestError, t))
    } finally {
      setLoading(false)
    }
  }, [isPlatform, refreshUser, t])

  useEffect(() => {
    void load()
  }, [load])

  const businessName = useMemo(() => new Map(businesses.map((item) => [item.id, item.name])), [businesses])
  // A new role starts as a copy of the built-in Salesperson.
  const salespersonKeys = useMemo(
    () => roles.find((role) => role.is_system && role.name === 'SALESPERSON')?.permissions.map((item) => item.key) ?? [],
    [roles],
  )

  function onSaved(saved: RolePublic) {
    setRoles((current) => {
      const others = current.filter((item) => item.id !== saved.id)
      return [...others, saved].sort((a, b) => Number(!a.is_system) - Number(!b.is_system) || a.name.localeCompare(b.name))
    })
    setNotice(panel === 'new' ? t('access:roleCreated') : 'Role saved.')
    setPanel(null)
  }

  async function onDelete(role: RolePublic) {
    if (!canUpdate || role.is_system) return
    setDeletingId(role.id)
    setNotice('')
    setError('')
    try {
      await api.delete(`/api/v1/roles/${role.id}`)
      setRoles((current) => current.filter((item) => item.id !== role.id))
      setNotice(t('access:roleDeleted'))
      if (panel !== null && panel !== 'new' && panel.id === role.id) setPanel(null)
    } catch (requestError) {
      setError(messageForError(requestError, t))
    } finally {
      setDeletingId(null)
      setDeleteTarget(null)
    }
  }

  if (loading && roles.length === 0) return <LoadingScreen />

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <PageTitle eyebrow="Admin" title={t('access:rolesTitle')} subtitle="What each role can open. Create a custom role when the defaults do not fit." />
        {canCreate || panel !== null ? (
          <ActionIcon
            primary
            title={panel !== null ? t('common:close') : t('access:createRole')}
            icon={panel !== null ? CloseRoundedIcon : AddRoundedIcon}
            onClick={() => {
              setNotice('')
              setPanel((open) => (open !== null ? null : 'new'))
            }}
          />
        ) : null}
      </Stack>

      {notice ? <Alert severity="success">{notice}</Alert> : null}
      {error ? <ErrorAlert message={error} /> : null}

      <Collapse in={panel !== null} unmountOnExit>
        <Box
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '14px',
            bgcolor: 'rgba(14,28,58,0.6)',
            p: { xs: 2, sm: 2.5 },
            boxShadow: '0 1px 2px rgba(9,9,11,0.04), 0 8px 24px -12px rgba(9,9,11,0.12)',
          }}
        >
          {panel !== null ? (
            <RoleEditor
              key={panel === 'new' ? 'new' : panel.id}
              role={panel === 'new' ? null : panel}
              grantable={grantable}
              startKeys={salespersonKeys}
              businesses={isPlatform ? businesses : undefined}
              readOnly={panel !== 'new' && !canUpdate}
              onSaved={onSaved}
            />
          ) : null}
        </Box>
      </Collapse>

      <Box
        sx={{
          overflowX: 'auto',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: '14px',
          bgcolor: 'rgba(14,28,58,0.6)',
          boxShadow: '0 1px 2px rgba(9,9,11,0.04)',
        }}
      >
        <Table
          size="small"
          sx={{
            minWidth: 1100,
            '& .MuiTableCell-root': { borderBottom: 'none' },
          }}
        >
          <TableHead>
            <TableRow sx={{ bgcolor: 'rgba(120,150,255,0.03)' }}>
              <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'rgba(120,150,255,0.03)', zIndex: 1, minWidth: 220 }}>
                {t('access:role')}
              </TableCell>
              {MATRIX_COLUMNS.map((column) => (
                <TableCell key={column} align="center" sx={{ whiteSpace: 'nowrap' }}>
                  {column}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {roles.map((role) => (
              <TableRow key={role.id} hover>
                <TableCell
                  sx={{
                    position: 'sticky',
                    left: 0,
                    bgcolor: 'rgba(14,28,58,0.6)',
                    zIndex: 1,
                    whiteSpace: 'nowrap',
                    borderRight: '1px solid rgba(120,150,255,0.05)',
                  }}
                >
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                    <NameAvatar name={roleLabel(role.name, t)} size={30} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>{roleLabel(role.name, t)}</Typography>
                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                        {role.is_system ? 'Built-in' : 'Custom'}
                        {role.company_id && businessName.get(role.company_id) ? ` · ${businessName.get(role.company_id)}` : ''} ·{' '}
                        {pageCount(role)} pages
                      </Typography>
                    </Box>
                    {role.is_system || !canUpdate ? (
                      <ActionIcon
                        title={`See what ${roleLabel(role.name, t)} can do`}
                        icon={VisibilityOutlinedIcon}
                        onClick={() => setPanel(role)}
                      />
                    ) : (
                      <ActionIcon title={`Edit ${roleLabel(role.name, t)}`} icon={EditOutlinedIcon} onClick={() => setPanel(role)} />
                    )}
                    {canUpdate && !role.is_system ? (
                      <DeleteIconButton
                        onClick={() => setDeleteTarget(role)}
                        disabled={deletingId === role.id}
                        tooltip={t('access:deleteRole')}
                      />
                    ) : null}
                  </Stack>
                </TableCell>
                {MATRIX_COLUMNS.map((column) => {
                  const cell = matrixCell(role, column)
                  return (
                    <TableCell key={column} align="center" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title={`${column}: ${cell.yes ? t('access:yes') : t('access:no')}${cell.note ? ` (${cell.note})` : ''}`}>
                        <Box
                          aria-label={cell.yes ? t('access:yes') : t('access:no')}
                          sx={{
                            mx: 'auto',
                            width: 26,
                            height: 26,
                            borderRadius: '8px',
                            display: 'grid',
                            placeItems: 'center',
                            bgcolor: cell.yes ? 'rgba(16,185,129,0.14)' : 'transparent',
                            color: cell.yes ? '#34d399' : '#C9D4EA',
                          }}
                        >
                          {cell.yes ? <CheckRoundedIcon sx={{ fontSize: 16 }} /> : <RemoveRoundedIcon sx={{ fontSize: 16 }} />}
                        </Box>
                      </Tooltip>
                      {cell.note ? (
                        <Typography component="div" sx={{ fontSize: 10.5, color: 'text.secondary', mt: 0.25 }}>
                          {cell.note}
                        </Typography>
                      ) : null}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('access:confirmDeleteRole')}
        description={deleteTarget ? roleLabel(deleteTarget.name, t) : undefined}
        confirmLabel={t('access:deleteRole')}
        loading={deletingId === deleteTarget?.id}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void onDelete(deleteTarget)
        }}
      />
    </Stack>
  )
}
