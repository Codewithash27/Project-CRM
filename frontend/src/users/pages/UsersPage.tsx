import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined'
import PersonOffOutlinedIcon from '@mui/icons-material/PersonOffOutlined'
import PersonOutlineIcon from '@mui/icons-material/PersonOutline'
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { AccessUser, CompanyOption, RolePublic, UserListData } from '../../auth/types'
import { PasswordField } from '../../auth/components/PasswordField'
import { usePasswordPolicy } from '../../auth/hooks/usePasswordPolicy'
import { fieldMessages, messageForError } from '../../auth/validation/errors'
import { isEmail, validatePassword } from '../../auth/validation/password'
import { roleLabel } from '../../access/role-label'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ErrorAlert } from '../../components/common/ErrorAlert'
import { LoadingScreen } from '../../components/common/LoadingScreen'
import { ApiError } from '../../services/api/errors'
import { api } from '../../services/api/client'
import { useAuth } from '../../store/auth-context'
import { ActionIcon, DataTable, Segmented, type Column } from '../../components/common/DataTable'
import { DeleteIconButton } from '../../components/common/DeleteIconButton'
import { NameAvatar, PageTitle, Pill, StatCard } from '../../components/common/ui'
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined'
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined'
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined'
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined'
import WorkspacePremiumOutlinedIcon from '@mui/icons-material/WorkspacePremiumOutlined'

const compactSelectSx = {
  minWidth: 150,
  '& .MuiOutlinedInput-root': { minHeight: 36, bgcolor: 'rgba(120,150,255,0.03)', boxShadow: 'none' },
  '& .MuiSelect-select': { py: '7px', fontSize: 13 },
} as const

const ROLE_BADGE: Record<string, { bg: string; color: string }> = {
  SUPER_ADMIN: { bg: 'rgba(22,139,255,0.14)', color: '#8CC6FF' },
  BUSINESS_OWNER: { bg: 'rgba(56,189,248,0.14)', color: '#38bdf8' },
  MARKETING: { bg: 'rgba(245,158,11,0.14)', color: '#fbbf24' },
  SALESPERSON: { bg: 'rgba(16,185,129,0.14)', color: '#34d399' },
}

function RoleBadge({ role, label }: { role: string; label: string }) {
  const tone = ROLE_BADGE[role] ?? { bg: 'rgba(16,185,129,0.14)', color: '#34d399' }
  return (
    <Chip
      size="small"
      label={label}
      sx={{ bgcolor: tone.bg, color: tone.color, fontWeight: 500, height: 24 }}
    />
  )
}

export function UsersPage() {
  const { t } = useTranslation(['access', 'auth', 'validation', 'common'])
  const theme = useTheme()
  const phone = useMediaQuery(theme.breakpoints.down('sm'))
  const { user } = useAuth()
  const { policy } = usePasswordPolicy()
  const [data, setData] = useState<UserListData | null>(null)
  const [roles, setRoles] = useState<RolePublic[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [orgFilter, setOrgFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [createOpen, setCreateOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mobile, setMobile] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [role, setRole] = useState('SALESPERSON')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [editTarget, setEditTarget] = useState<AccessUser | null>(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editCompany, setEditCompany] = useState('')
  const [editRole, setEditRole] = useState('SALESPERSON')
  const [editMobile, setEditMobile] = useState('')
  const [roleTarget, setRoleTarget] = useState<AccessUser | null>(null)
  const [selectedRole, setSelectedRole] = useState('SALESPERSON')
  const [statusTarget, setStatusTarget] = useState<AccessUser | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AccessUser | null>(null)
  const canDelete = Boolean(user?.permissions.includes('users.delete') || user?.roles.includes('SUPER_ADMIN'))

  const load = useCallback(async () => {
    setError('')
    try {
      const [userResult, roleResult] = await Promise.all([
        api.get<UserListData>('/api/v1/users?limit=100'),
        api.get<RolePublic[]>('/api/v1/roles'),
      ])
      setData(userResult.data)
      setRoles(roleResult.data)
      setCompanyId((current) => current || userResult.data.companies[0]?.id || '')
      setRole((current) => {
        if (roleResult.data.some((item) => item.name === current)) return current
        return roleResult.data.find((item) => item.name === 'SALESPERSON')?.name ?? roleResult.data[0]?.name ?? ''
      })
    } catch (requestError) {
      setError(messageForError(requestError, t))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  const organisations = useMemo(() => {
    const map = new Map<string, string>()
    for (const account of data?.items ?? []) {
      if (account.company_id && account.company_name) map.set(account.company_id, account.company_name)
    }
    for (const company of data?.companies ?? []) map.set(company.id, company.name)
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [data])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data?.items ?? []).filter((account) => {
      if (roleFilter !== 'ALL' && !account.roles.includes(roleFilter)) return false
      if (orgFilter === 'PLATFORM' && account.company_id) return false
      if (orgFilter !== 'ALL' && orgFilter !== 'PLATFORM' && account.company_id !== orgFilter) return false
      if (statusFilter === 'ACTIVE' && !account.is_active) return false
      if (statusFilter === 'INACTIVE' && account.is_active) return false
      if (!q) return true
      const haystack = [
        account.full_name,
        account.email,
        account.mobile ?? '',
        account.company_name ?? 'Platform',
        ...account.roles.map((item) => roleLabel(item, t)),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [data?.items, orgFilter, roleFilter, search, statusFilter, t])

  function closeCreate() {
    if (saving) return
    setCreateOpen(false)
    setFullName('')
    setEmail('')
    setPassword('')
    setMobile('')
    setFieldErrors({})
  }

  function openEdit(account: AccessUser) {
    setEditTarget(account)
    setEditName(account.full_name)
    setEditEmail(account.email)
    setEditCompany(account.company_id ?? '')
    setEditRole(account.roles[0] ?? 'SALESPERSON')
    setEditMobile(account.mobile ?? '')
    setFieldErrors({})
  }

  function closeEdit() {
    if (saving) return
    setEditTarget(null)
    setFieldErrors({})
  }

  function closeRoleDialog() {
    setRoleTarget(null)
  }

  function closeStatusDialog() {
    setStatusTarget(null)
  }

  function closeDeleteDialog() {
    setDeleteTarget(null)
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (fullName.trim().length < 2) next.full_name = t('validation:fullNameMin')
    if (!isEmail(email)) next.email = t('validation:email')
    if (policy) {
      const code = validatePassword(password, policy)
      if (code) next.password = t(`validation:${code}`, { count: policy.min_length })
    } else if (!password) {
      next.password = t('validation:required')
    }
    if (!role) next.role = t('access:selectRole')
    if (data?.companies.length && !companyId && role !== 'SUPER_ADMIN') {
      next.company_id = t('access:chooseOrganisation')
    }
    setFieldErrors(next)
    if (Object.keys(next).length > 0) return
    setSaving(true)
    setNotice('')
    setError('')
    try {
      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
        preferred_language: 'en',
      }
      if (companyId) payload.company_id = companyId
      if (mobile.trim()) payload.mobile = mobile.trim()
      await api.post<AccessUser>('/api/v1/users', payload)
      setNotice(t('access:userCreated'))
      setFullName('')
      setEmail('')
      setPassword('')
      setMobile('')
      setCreateOpen(false)
      setFieldErrors({})
      await load()
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.details.length > 0) {
        setFieldErrors(fieldMessages(requestError, t, policy))
      }
      setError(messageForError(requestError, t))
    } finally {
      setSaving(false)
    }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editTarget) return
    const next: Record<string, string> = {}
    if (editName.trim().length < 2) next.full_name = t('validation:fullNameMin')
    if (!editRole) next.role = t('access:selectRole')
    setFieldErrors(next)
    if (Object.keys(next).length > 0) return
    setSaving(true)
    setNotice('')
    setError('')
    try {
      await api.patch(`/api/v1/users/${editTarget.id}`, {
        full_name: editName.trim(),
        role: editRole,
        company_id: editCompany || null,
        mobile: editMobile.trim() || null,
      })
      setNotice(t('access:userUpdated'))
      setEditTarget(null)
      setFieldErrors({})
      await load()
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.details.length > 0) {
        setFieldErrors(fieldMessages(requestError, t, policy))
      }
      setError(messageForError(requestError, t))
    } finally {
      setSaving(false)
    }
  }

  async function saveRole() {
    if (!roleTarget) return
    setBusyId(roleTarget.id)
    setNotice('')
    try {
      await api.patch(`/api/v1/users/${roleTarget.id}/role`, { role: selectedRole })
      setNotice(t('access:roleUpdated'))
      setRoleTarget(null)
      await load()
    } catch (requestError) {
      setError(messageForError(requestError, t))
    } finally {
      setBusyId(null)
    }
  }

  async function saveStatus() {
    if (!statusTarget) return
    setBusyId(statusTarget.id)
    setNotice('')
    try {
      await api.patch(`/api/v1/users/${statusTarget.id}/status`, { is_active: !statusTarget.is_active })
      setNotice(statusTarget.is_active ? t('access:userDeactivated') : t('access:userActivated'))
      setStatusTarget(null)
      await load()
    } catch (requestError) {
      setError(messageForError(requestError, t))
    } finally {
      setBusyId(null)
    }
  }

  async function deleteUser() {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    setNotice('')
    setError('')
    try {
      await api.delete(`/api/v1/users/${deleteTarget.id}`)
      setNotice(t('access:userDeleted'))
      setDeleteTarget(null)
      await load()
    } catch (requestError) {
      setError(messageForError(requestError, t))
    } finally {
      setBusyId(null)
    }
  }

  if (loading && !data) return <LoadingScreen />

  const companies: CompanyOption[] = data?.companies ?? []

  const allUsers = data?.items ?? []
  const userColumns: Column<(typeof allUsers)[number]>[] = [
    {
      key: 'name',
      label: t('access:name'),
      render: (account) => (
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <NameAvatar name={account.full_name} size={32} />
          <Box sx={{ minWidth: 0 }}>
            <Typography fontWeight={600} noWrap sx={{ fontSize: '0.8125rem' }}>
              {account.full_name}
              {account.id === user?.id ? (
                <Box component="span" sx={{ ml: 0.75, fontSize: 11, color: '#4DA6FF', fontWeight: 600 }}>
                  You
                </Box>
              ) : null}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap display="block">
              {account.email}
              {account.mobile ? ` · ${account.mobile}` : ''}
            </Typography>
          </Box>
        </Stack>
      ),
    },
    {
      key: 'org',
      label: t('access:organisation'),
      hideBelow: 'lg',
      render: (account) => account.company_name ?? t('access:platform'),
    },
    {
      key: 'role',
      label: t('access:role'),
      render: (account) => (
        <Stack direction="row" spacing={0.75}>
          {account.roles.map((item) => (
            <RoleBadge key={item} role={item} label={roleLabel(item, t)} />
          ))}
        </Stack>
      ),
    },
    {
      key: 'status',
      label: t('access:status'),
      render: (account) => (
        <Pill label={account.is_active ? t('access:active') : t('access:inactive')} tone={account.is_active ? 'good' : 'default'} dot />
      ),
    },
  ]

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <PageTitle eyebrow="Admin" title={t('access:usersTitle')} subtitle="People who can sign in, their role and their business." />
        {data?.can_create ? (
          <ActionIcon primary title={t('access:createUser')} icon={PersonAddAlt1OutlinedIcon} onClick={() => setCreateOpen(true)} />
        ) : null}
      </Stack>

      {notice ? <Alert severity="success">{notice}</Alert> : null}
      {error ? <ErrorAlert message={error} /> : null}

      <Box className="ink-stagger" sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
        <StatCard accent="blue" label="People" value={String(allUsers.length)} hint="Can sign in" icon={PeopleAltOutlinedIcon} />
        <StatCard label="Active" value={String(allUsers.filter((u) => u.is_active).length)} hint="Signed-in access on" icon={HowToRegOutlinedIcon} accent="mint" />
        <StatCard label="Business owners" value={String(allUsers.filter((u) => u.roles.includes('BUSINESS_OWNER')).length)} hint="Run a business" icon={WorkspacePremiumOutlinedIcon} accent="violet" />
        <StatCard label="Salespeople" value={String(allUsers.filter((u) => u.roles.includes('SALESPERSON')).length)} hint="Work the leads" icon={SupportAgentOutlinedIcon} accent="cyan" />
      </Box>

      <DataTable
        rows={filtered}
        columns={userColumns}
        getRowId={(account) => account.id}
        search={search}
        onSearch={setSearch}
        searchPlaceholder={t('access:searchUsersPlaceholder')}
        countLabel={t('access:showingUsers', { count: filtered.length, total: data?.total ?? 0 })}
        filters={
          <>
            <TextField
              select
              size="small"
              aria-label={t('access:filterRole')}
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              sx={compactSelectSx}
            >
              <MenuItem value="ALL">{t('access:allRoles')}</MenuItem>
              {roles.map((item) => (
                <MenuItem key={item.id} value={item.name}>
                  {roleLabel(item.name, t)}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              aria-label={t('access:filterOrganisation')}
              value={orgFilter}
              onChange={(event) => setOrgFilter(event.target.value)}
              sx={compactSelectSx}
            >
              <MenuItem value="ALL">{t('access:allOrganisations')}</MenuItem>
              <MenuItem value="PLATFORM">{t('access:platform')}</MenuItem>
              {organisations.map(([id, name]) => (
                <MenuItem key={id} value={id}>
                  {name}
                </MenuItem>
              ))}
            </TextField>
            <Segmented
              label={t('access:filterStatus')}
              value={statusFilter as 'ALL' | 'ACTIVE' | 'INACTIVE'}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All' },
                { value: 'ACTIVE', label: t('access:active') },
                { value: 'INACTIVE', label: t('access:inactive') },
              ]}
            />
          </>
        }
        rowActions={(account) => {
          const isSelf = account.id === user?.id
          const busy = isSelf || busyId === account.id
          const primaryRole = account.roles[0] ?? ''
          return (
            <>
              <ActionIcon title={t('access:editUser')} icon={EditOutlinedIcon} disabled={busy} onClick={() => openEdit(account)} />
              <ActionIcon
                title={t('access:changeRole')}
                icon={ManageAccountsOutlinedIcon}
                disabled={busy}
                onClick={() => {
                  setSelectedRole(primaryRole || 'SALESPERSON')
                  setRoleTarget(account)
                }}
              />
              <ActionIcon
                title={account.is_active ? t('access:deactivate') : t('access:activate')}
                icon={account.is_active ? PersonOffOutlinedIcon : PersonOutlineIcon}
                tone={account.is_active ? 'danger' : 'default'}
                disabled={busy}
                onClick={() => setStatusTarget(account)}
              />
              {canDelete ? (
                <DeleteIconButton onClick={() => setDeleteTarget(account)} disabled={busy} tooltip={t('access:deleteUser')} />
              ) : null}
            </>
          )
        }}
        mobileTitle={(account) => (
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <NameAvatar name={account.full_name} size={32} />
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 600, fontSize: 13.5 }}>
                {account.full_name}
              </Typography>
              <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>
                {account.roles.map((item) => roleLabel(item, t)).join(', ')} · {account.company_name ?? t('access:platform')}
              </Typography>
            </Box>
          </Stack>
        )}
        empty={{ icon: PeopleAltOutlinedIcon, title: t('access:noUsers'), hint: 'Try another search or filter.' }}
      />

      <Dialog open={createOpen} onClose={closeCreate} fullScreen={phone} fullWidth maxWidth="sm" aria-labelledby="create-user-title">
        <Box component="form" onSubmit={(event) => void onCreate(event)}>
          <DialogTitle id="create-user-title">{t('access:createUser')}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <Typography color="text.secondary">{t('access:createUserHint')}</Typography>
              <TextField
                label={t('auth:fullName')}
                value={fullName}
                required
                fullWidth
                autoFocus
                error={Boolean(fieldErrors.full_name)}
                helperText={fieldErrors.full_name}
                disabled={saving}
                onChange={(event) => setFullName(event.target.value)}
              />
              <TextField
                label={t('auth:email')}
                type="email"
                value={email}
                required
                fullWidth
                error={Boolean(fieldErrors.email)}
                helperText={fieldErrors.email}
                disabled={saving}
                onChange={(event) => setEmail(event.target.value)}
              />
              <PasswordField
                id="create-user-password"
                label={t('auth:password')}
                autoComplete="new-password"
                value={password}
                error={fieldErrors.password}
                disabled={saving}
                onChange={setPassword}
              />
              <TextField
                label={t('access:mobileNumber')}
                value={mobile}
                fullWidth
                disabled={saving}
                placeholder="9876543210"
                error={Boolean(fieldErrors.mobile)}
                helperText={fieldErrors.mobile || t('access:mobileHint')}
                onChange={(event) => setMobile(event.target.value)}
              />
              <TextField
                select
                label={t('access:organisation')}
                value={companyId}
                required={companies.length > 0 && role !== 'SUPER_ADMIN'}
                fullWidth
                error={Boolean(fieldErrors.company_id)}
                helperText={fieldErrors.company_id || t('access:organisationHint')}
                disabled={saving || companies.length === 0}
                onChange={(event) => setCompanyId(event.target.value)}
              >
                {companies.map((company) => (
                  <MenuItem key={company.id} value={company.id}>
                    {company.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label={t('access:selectRole')}
                value={role}
                required
                fullWidth
                error={Boolean(fieldErrors.role)}
                helperText={fieldErrors.role}
                disabled={saving}
                onChange={(event) => setRole(event.target.value)}
              >
                {roles.map((item) => (
                  <MenuItem key={item.id} value={item.name}>
                    {roleLabel(item.name, t)}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2, flexDirection: { xs: 'column-reverse', sm: 'row' }, gap: 1 }}>
            <Button type="button" onClick={closeCreate} disabled={saving} fullWidth={phone}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" variant="contained" disabled={saving} fullWidth={phone}>
              {saving ? t('auth:submitting') : t('access:createUser')}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog open={Boolean(editTarget)} onClose={closeEdit} fullScreen={phone} fullWidth maxWidth="sm" aria-labelledby="edit-user-title">
        <Box component="form" onSubmit={(event) => void saveEdit(event)}>
          <DialogTitle id="edit-user-title" sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1 }}>
            <Box component="span" sx={{ flex: 1 }}>
              {t('access:editUser')}
            </Box>
            <IconButton
              type="button"
              aria-label={t('common:close')}
              color="error"
              onClick={closeEdit}
              edge="end"
              size="small"
              disabled={saving}
            >
              <CloseOutlinedIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <TextField
                label={t('auth:fullName')}
                value={editName}
                required
                fullWidth
                autoFocus
                error={Boolean(fieldErrors.full_name)}
                helperText={fieldErrors.full_name}
                disabled={saving}
                onChange={(event) => setEditName(event.target.value)}
              />
              <TextField
                label={t('access:mobileNumber')}
                value={editMobile}
                fullWidth
                disabled={saving}
                placeholder="9876543210"
                error={Boolean(fieldErrors.mobile)}
                helperText={fieldErrors.mobile || t('access:mobileHint')}
                onChange={(event) => setEditMobile(event.target.value)}
              />
              <TextField
                label={t('auth:email')}
                type="email"
                value={editEmail}
                fullWidth
                disabled
              />
              <TextField
                select
                label={t('access:organisation')}
                value={editCompany}
                fullWidth
                error={Boolean(fieldErrors.company_id)}
                helperText={fieldErrors.company_id || t('access:organisationEditHint')}
                disabled={saving}
                onChange={(event) => setEditCompany(event.target.value)}
              >
                <MenuItem value="">{t('access:noneOrganisation')}</MenuItem>
                {companies.map((company) => (
                  <MenuItem key={company.id} value={company.id}>
                    {company.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label={t('access:selectRole')}
                value={editRole}
                required
                fullWidth
                error={Boolean(fieldErrors.role)}
                helperText={fieldErrors.role}
                disabled={saving}
                onChange={(event) => setEditRole(event.target.value)}
              >
                {roles.map((item) => (
                  <MenuItem key={item.id} value={item.name}>
                    {roleLabel(item.name, t)}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2, flexDirection: { xs: 'column-reverse', sm: 'row' }, gap: 1 }}>
            <Button type="button" onClick={closeEdit} disabled={saving} fullWidth={phone}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" variant="contained" disabled={saving} fullWidth={phone}>
              {saving ? t('auth:submitting') : t('common:save')}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog open={Boolean(roleTarget)} onClose={closeRoleDialog} aria-labelledby="change-role-title">
        <DialogTitle id="change-role-title" sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1 }}>
          <Box component="span" sx={{ flex: 1 }}>
            {t('access:confirmRole')}
          </Box>
          <IconButton
            type="button"
            aria-label={t('common:close')}
            color="error"
            onClick={closeRoleDialog}
            edge="end"
            size="small"
          >
            <CloseOutlinedIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {roleTarget ? (
            <Typography color="text.secondary" sx={{ mb: 1.5 }}>
              {roleTarget.full_name} · {roleTarget.company_name ?? t('access:platform')}
            </Typography>
          ) : null}
          <TextField
            select
            fullWidth
            label={t('access:selectRole')}
            value={selectedRole}
            onChange={(event) => setSelectedRole(event.target.value)}
            sx={{ mt: 0.5, minWidth: { xs: '100%', sm: 280 } }}
          >
            {roles.map((item) => (
              <MenuItem key={item.id} value={item.name}>
                {roleLabel(item.name, t)}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button
            type="button"
            onClick={(event) => {
              event.preventDefault()
              closeRoleDialog()
            }}
          >
            {t('common:cancel')}
          </Button>
          <Button type="button" variant="contained" onClick={() => void saveRole()}>
            {t('common:save')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(statusTarget)} onClose={closeStatusDialog} aria-labelledby="status-title">
        <DialogTitle id="status-title">
          {statusTarget?.is_active ? t('access:confirmDeactivate') : t('access:confirmActivate')}
        </DialogTitle>
        <DialogActions>
          <Button
            type="button"
            onClick={(event) => {
              event.preventDefault()
              closeStatusDialog()
            }}
          >
            {t('common:cancel')}
          </Button>
          <Button type="button" variant="contained" onClick={() => void saveStatus()}>
            {t('common:save')}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('access:confirmDeleteUser')}
        description={
          deleteTarget ? (
            <Typography color="text.secondary">
              {deleteTarget.full_name} · {deleteTarget.email}
            </Typography>
          ) : undefined
        }
        confirmLabel={t('access:deleteUser')}
        loading={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onCancel={closeDeleteDialog}
        onConfirm={() => void deleteUser()}
      />
    </Stack>
  )
}
