import {
  Alert,
  Box,
  Button,
  Collapse,
  Tooltip,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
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
import {
  CUSTOM_ROLE_MENUS,
  DEFAULT_CUSTOM_MENUS,
  MATRIX_COLUMNS,
  type CustomRoleMenu,
  matrixCell,
  pageCount,
  permissionsFromMenus,
} from '../role-menus'
import { ActionIcon } from '../../components/common/DataTable'
import { NameAvatar, PageTitle } from '../../components/common/ui'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded'

export function RolesPage() {
  const { t } = useTranslation(['access', 'common'])
  const { user, refreshUser } = useAuth()
  const isPlatform = Boolean(user?.is_platform_admin)
  const canCreate = Boolean(user?.permissions.includes('roles.create'))
  const canUpdate = Boolean(user?.permissions.includes('roles.update'))
  const [showCreate, setShowCreate] = useState(false)
  const [roles, setRoles] = useState<RolePublic[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<RolePublic | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [createName, setCreateName] = useState('')
  const [menus, setMenus] = useState<CustomRoleMenu[]>([...DEFAULT_CUSTOM_MENUS])
  // A custom role belongs to one business; the platform admin picks which.
  const [businesses, setBusinesses] = useState<{ id: string; name: string }[]>([])
  const [businessId, setBusinessId] = useState('')
  const [createError, setCreateError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [, roleResult] = await Promise.all([refreshUser(), api.get<RolePublic[]>('/api/v1/roles')])
      setRoles(roleResult.data)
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

  function toggleMenu(menu: CustomRoleMenu, on: boolean) {
    setMenus((current) => (on ? [...current, menu] : current.filter((item) => item !== menu)))
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    if (!canCreate) return
    if (createName.trim().length < 2) {
      setCreateError(t('access:roleNameRequired'))
      return
    }
    if (menus.length === 0) {
      setCreateError(t('access:tickOneMenu'))
      return
    }
    if (isPlatform && !businessId) {
      setCreateError(t('access:chooseBusiness'))
      return
    }
    setCreating(true)
    setCreateError('')
    setNotice('')
    setError('')
    try {
      const result = await api.post<RolePublic>('/api/v1/roles', {
        name: createName.trim(),
        description: 'Custom role',
        permissions: permissionsFromMenus(menus),
        ...(isPlatform ? { company_id: businessId } : {}),
      })
      setRoles((current) => [...current, result.data].sort((a, b) => a.name.localeCompare(b.name)))
      setCreateName('')
      setMenus([...DEFAULT_CUSTOM_MENUS])
      setNotice(t('access:roleCreated'))
      setShowCreate(false)
    } catch (requestError) {
      setCreateError(messageForError(requestError, t))
    } finally {
      setCreating(false)
    }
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
        {canCreate ? (
          <ActionIcon
            primary
            title={showCreate ? t('common:cancel') : t('access:createRole')}
            icon={showCreate ? CloseRoundedIcon : AddRoundedIcon}
            onClick={() => setShowCreate((open) => !open)}
          />
        ) : null}
      </Stack>

      {notice ? <Alert severity="success">{notice}</Alert> : null}
      {error ? <ErrorAlert message={error} /> : null}

      <Collapse in={canCreate && showCreate} unmountOnExit>
        <Box
          component="form"
          onSubmit={(event) => void onCreate(event)}
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '14px',
            bgcolor: 'rgba(14,28,58,0.6)',
            p: { xs: 2, sm: 2.5 },
            boxShadow: '0 1px 2px rgba(9,9,11,0.04), 0 8px 24px -12px rgba(9,9,11,0.12)',
          }}
        >
          <Typography sx={{ fontWeight: 600, mb: 0.5 }}>{t('access:createRole')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t('access:createRoleHintSimple')}
          </Typography>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { sm: 'flex-end' }, mb: 1.5 }}
          >
            <TextField
              size="small"
              label={t('access:roleName')}
              value={createName}
              required
              fullWidth
              placeholder="Telecaller"
              disabled={creating}
              onChange={(event) => setCreateName(event.target.value)}
              sx={{ maxWidth: { sm: 260 } }}
            />
            {isPlatform ? (
              <TextField
                select
                size="small"
                label={t('access:roleBusiness')}
                value={businessId}
                required
                fullWidth
                disabled={creating}
                onChange={(event) => setBusinessId(event.target.value)}
                sx={{ maxWidth: { sm: 320 } }}
              >
                {businesses.map((item) => (
                  <MenuItem key={item.id} value={item.id}>
                    {item.name}
                  </MenuItem>
                ))}
              </TextField>
            ) : null}
          </Stack>

          <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', mb: 2 }}>
            {CUSTOM_ROLE_MENUS.map((menu) => (
              <FormControlLabel
                key={menu}
                control={
                  <Checkbox
                    size="small"
                    checked={menus.includes(menu)}
                    disabled={creating}
                    onChange={(event) => toggleMenu(menu, event.target.checked)}
                  />
                }
                label={<Typography variant="body2">{menu}</Typography>}
                sx={{ mr: 1.5 }}
              />
            ))}
          </Stack>

          {createError ? (
            <Typography color="error" variant="body2" sx={{ mb: 1.5 }}>
              {createError}
            </Typography>
          ) : null}

          <Button type="submit" variant="contained" disabled={creating} startIcon={<CheckRoundedIcon />}>
            {creating ? t('common:loading') : t('access:createRole')}
          </Button>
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
