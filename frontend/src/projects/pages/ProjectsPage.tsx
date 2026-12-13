import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import {
  Alert,
  Box,
  Button,
  InputBase,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { DeleteIconButton } from '../../components/common/DeleteIconButton'
import { ErrorAlert } from '../../components/common/ErrorAlert'
import { LoadingScreen } from '../../components/common/LoadingScreen'
import { ApiError } from '../../services/api/errors'
import { api } from '../../services/api/client'
import { useAuth } from '../../store/auth-context'
import { ActionIcon, DataTable, Segmented, type Column } from '../../components/common/DataTable'
import { PageTitle, Pill } from '../../components/common/ui'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import WorkOutlineOutlinedIcon from '@mui/icons-material/WorkOutlineOutlined'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'

interface CompanyOption {
  id: string
  name: string
  status: string
}

interface ProjectItem {
  id: string
  company_id: string
  company_name: string
  name: string
  code: string
  template: string
  description: string
  status: string
  lead_count: number
  next_lead_number: string
}

interface ProjectList {
  can_create: boolean
  companies: CompanyOption[]
  items: ProjectItem[]
}

function cleanCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12)
}

function codeIsValid(code: string) {
  return /^[A-Z][A-Z0-9-]{1,11}$/.test(code) && !code.endsWith('-') && !code.includes('--')
}

export function ProjectsPage() {
  const theme = useTheme()
  const phone = useMediaQuery(theme.breakpoints.down('sm'))
  const navigate = useNavigate()
  const { user } = useAuth()
  const canOpenLeads = Boolean(user?.roles.some((role) => role === 'BUSINESS_OWNER' || role === 'SALESPERSON'))
  const [data, setData] = useState<ProjectList | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ProjectItem | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState('active')
  const [companyId, setCompanyId] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<ProjectItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [view, setView] = useState<'grid' | 'table'>(() => (localStorage.getItem('projects:view') === 'table' ? 'table' : 'grid'))

  function changeView(next: 'grid' | 'table') {
    setView(next)
    localStorage.setItem('projects:view', next)
  }

  function askDelete(project: ProjectItem) {
    if (project.lead_count > 0) {
      setNotice('')
      setError('This project still has leads. Mark it inactive instead of deleting it.')
      return
    }
    setError('')
    setDeleteTarget(project)
  }

  const load = useCallback(async () => {
    setError('')
    try {
      const result = await api.get<ProjectList>('/api/v1/projects')
      setData(result.data)
      setCompanyId((current) => current || result.data.companies[0]?.id || '')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const selectedCompany = data?.companies.find((company) => company.id === companyId)
  const duplicate = useMemo(
    () =>
      Boolean(
        data?.items.some(
          (project) =>
            project.id !== editing?.id && project.company_id === companyId && project.code === code,
        ),
      ),
    [code, companyId, data?.items, editing],
  )
  const preview = codeIsValid(code) ? `${code}-0001` : 'Enter a short code'

  function resetForm() {
    setEditing(null)
    setName('')
    setCode('')
    setDescription('')
    setStatus('active')
    setFieldErrors({})
  }

  function openCreate() {
    resetForm()
    setOpen(true)
  }

  function openEdit(project: ProjectItem) {
    setEditing(project)
    setName(project.name)
    setCode(project.code)
    setDescription(project.description)
    setStatus(project.status === 'inactive' ? 'inactive' : 'active')
    setCompanyId(project.company_id)
    setFieldErrors({})
    setOpen(true)
  }

  function closeForm() {
    if (saving) return
    setOpen(false)
    setFieldErrors({})
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (name.trim().length < 2) next.name = 'Project name must be at least 2 characters.'
    if (editing) {
      if (description.trim().length > 500) next.description = 'Description must be 500 characters or fewer.'
      if (!companyId) next.company_id = 'Choose a business.'
      else if (duplicate) next.company_id = 'This business already has a project with that short code.'
    } else {
      if (!codeIsValid(code)) next.code = 'Use 2 to 12 letters, numbers, or hyphens, starting with a letter.'
      else if (duplicate) next.code = 'This business already has a project with that short code.'
      if (!companyId) next.company_id = 'Choose a business.'
    }
    setFieldErrors(next)
    if (Object.keys(next).length > 0) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = editing
        ? await api.patch<ProjectList>(`/api/v1/projects/${editing.id}`, {
            name: name.trim(),
            description: description.trim(),
            status,
            company_id: companyId,
          })
        : await api.post<ProjectList>('/api/v1/projects', {
            name: name.trim(),
            code,
            company_id: companyId,
            template: 'GENERIC',
          })
      setData(result.data)
      resetForm()
      setOpen(false)
      setNotice(result.message)
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.details.length > 0) {
        const mapped: Record<string, string> = {}
        for (const detail of requestError.details) mapped[detail.field] = detail.message
        setFieldErrors(mapped)
      }
      setError(requestError instanceof ApiError ? requestError.message : 'Something went wrong. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setError('')
    setNotice('')
    try {
      const result = await api.delete<ProjectList>(`/api/v1/projects/${deleteTarget.id}`)
      setData(result.data)
      setNotice(result.message)
      setDeleteTarget(null)
    } catch (requestError) {
      setDeleteTarget(null)
      setError(requestError instanceof ApiError ? requestError.message : 'Could not delete this project.')
    } finally {
      setDeleting(false)
    }
  }

  if (loading && !data) return <LoadingScreen />

  const allItems = data?.items ?? []
  const q = search.trim().toLowerCase()
  const rows = allItems.filter((project) => {
    if (statusFilter === 'active' && project.status !== 'active') return false
    if (statusFilter === 'inactive' && project.status === 'active') return false
    return !q || [project.name, project.code, project.company_name, project.description].join(' ').toLowerCase().includes(q)
  })
  const emptyState = {
    icon: WorkOutlineOutlinedIcon,
    title: q || statusFilter !== 'all' ? 'No project matches' : 'No project yet',
    hint:
      q || statusFilter !== 'all'
        ? 'Try another search or filter.'
        : data?.can_create
          ? 'The first project you create will appear here.'
          : 'Ask your business owner to add you to a project on Team.',
  }
  const tableColumns: Column<ProjectItem>[] = [
    {
      key: 'name',
      label: 'Project',
      render: (project) => (
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <CodeTile project={project} size={32} />
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600, fontSize: 13.5 }}>
              {project.name}
            </Typography>
            <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary', maxWidth: 360 }}>
              {project.description || 'No description'}
            </Typography>
          </Box>
        </Stack>
      ),
    },
    ...(data?.can_create
      ? [{ key: 'company', label: 'Business', hideBelow: 'lg' as const, render: (project: ProjectItem) => project.company_name }]
      : []),
    {
      key: 'code',
      label: 'Code',
      render: (project) => (
        <Box component="code" sx={{ fontSize: 12, px: 0.75, py: 0.25, borderRadius: '5px', bgcolor: 'rgba(120,150,255,0.06)', color: '#C9D4EA' }}>
          {project.code}
        </Box>
      ),
    },
    {
      key: 'leads',
      label: 'Leads',
      align: 'right',
      render: (project) => (
        <Typography component="span" sx={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
          {project.lead_count}
        </Typography>
      ),
    },
    {
      key: 'next',
      label: 'Next number',
      hideBelow: 'md',
      render: (project) => (
        <Typography component="span" sx={{ fontSize: 12.5, color: 'text.secondary', fontFamily: 'ui-monospace, Menlo, monospace' }}>
          {project.next_lead_number}
        </Typography>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (project) => (
        <Pill label={project.status === 'active' ? 'Active' : 'Inactive'} tone={project.status === 'active' ? 'good' : 'default'} dot />
      ),
    },
  ]

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <PageTitle eyebrow="Workspace" title="Projects" subtitle="Each project has its own lead numbers, pipeline and team." />
        {data?.can_create ? <ActionIcon primary title="Create project" icon={AddRoundedIcon} onClick={openCreate} /> : null}
      </Stack>
      {notice ? <Alert severity="success">{notice}</Alert> : null}
      {error ? <ErrorAlert message={error} /> : null}

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        useFlexGap
        sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{
            alignItems: 'center',
            px: 1.25,
            height: 36,
            width: { xs: '100%', sm: 280 },
            borderRadius: '9px',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'rgba(14,28,58,0.6)',
            transition: 'border-color .15s, box-shadow .15s',
            '&:focus-within': { borderColor: '#4DA6FF', boxShadow: '0 0 0 3px rgba(22,139,255,0.25)' },
          }}
        >
          <SearchRoundedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
          <InputBase
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects…"
            inputProps={{ 'aria-label': 'Search projects' }}
            sx={{ flex: 1, fontSize: 13 }}
          />
        </Stack>
        <Segmented
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All', count: allItems.length },
            { value: 'active', label: 'Active', count: allItems.filter((p) => p.status === 'active').length },
            { value: 'inactive', label: 'Inactive', count: allItems.filter((p) => p.status !== 'active').length },
          ]}
        />
        <Box sx={{ flex: 1 }} />
        <Segmented
          label="View"
          value={view}
          onChange={changeView}
          options={[
            { value: 'grid', label: 'Cards' },
            { value: 'table', label: 'Table' },
          ]}
        />
      </Stack>

      {view === 'table' ? (
        <DataTable
          rows={rows}
          columns={tableColumns}
          getRowId={(project) => project.id}
          onRowClick={canOpenLeads ? (project) => navigate(`/app/leads?project=${project.id}`) : undefined}
          countLabel={`${rows.length} of ${allItems.length}`}
          rowActions={(project) => (
            <>
              {canOpenLeads ? (
                <ActionIcon title="Open leads" icon={ArrowForwardRoundedIcon} onClick={() => navigate(`/app/leads?project=${project.id}`)} />
              ) : null}
              {data?.can_create ? <ActionIcon title={`Edit ${project.name}`} icon={EditOutlinedIcon} onClick={() => openEdit(project)} /> : null}
              {data?.can_create ? (
                <DeleteIconButton
                  onClick={() => askDelete(project)}
                  disabled={deleting}
                  tooltip={project.lead_count > 0 ? 'This project has leads. Mark it inactive instead.' : `Delete ${project.name}`}
                />
              ) : null}
            </>
          )}
          mobileTitle={(project) => (
            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
              <CodeTile project={project} />
              <Box sx={{ minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 600, fontSize: 13.5 }}>
                  {project.name}
                </Typography>
                <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>
                  {project.lead_count} leads · next {project.next_lead_number}
                </Typography>
              </Box>
            </Stack>
          )}
          empty={emptyState}
        />
      ) : rows.length === 0 ? (
        <DataTable rows={[]} columns={[]} getRowId={() => ''} empty={emptyState} />
      ) : (
      <Box
          className="ink-stagger"
        sx={{
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr', xl: 'repeat(4, minmax(0, 1fr))' },
        }}
      >
        {rows.map((project) => (
          <Box
            key={project.id}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '14px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'rgba(14,28,58,0.6)',
              boxShadow: '0 1px 2px rgba(9,9,11,0.04)',
              minWidth: 0,
              overflow: 'hidden',
              transition: 'border-color .15s, box-shadow .15s',
              '&:hover': { borderColor: 'rgba(255,255,255,0.16)', boxShadow: '0 12px 32px -16px rgba(9,9,11,0.28)' },
            }}
          >
            <Box sx={{ p: { xs: 2, sm: 2.25 }, flex: 1 }}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start', mb: 1.5 }}>
                <CodeTile project={project} />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontWeight: 600, fontSize: '0.9375rem', letterSpacing: '-0.01em', overflowWrap: 'anywhere' }}>
                    {project.name}
                  </Typography>
                  <Typography sx={{ color: 'text.secondary', fontSize: 12, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                    {project.code}
                    {data?.can_create ? ` · ${project.company_name}` : ''}
                  </Typography>
                </Box>
                <Pill
                  label={project.status === 'active' ? 'Active' : 'Inactive'}
                  tone={project.status === 'active' ? 'good' : 'default'}
                  dot
                />
              </Stack>
              <Typography
                sx={{
                  color: 'text.secondary',
                  fontSize: 13,
                  overflowWrap: 'anywhere',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  minHeight: '2.9em',
                }}
              >
                {project.description || 'No description.'}
              </Typography>
              <Stack direction="row" spacing={3} sx={{ mt: 2 }}>
                <Box>
                  <Typography sx={{ fontSize: '1.5rem', fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
                    {project.lead_count}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>
                    {project.lead_count === 1 ? 'Lead' : 'Leads'}
                  </Typography>
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.5, mt: '5px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                    {project.next_lead_number}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>Next number</Typography>
                </Box>
              </Stack>
            </Box>
            <Stack
              direction="row"
              spacing={0.5}
              sx={{ px: 1.5, py: 1, alignItems: 'center', borderTop: '1px solid', borderColor: 'divider', bgcolor: 'rgba(120,150,255,0.03)' }}
            >
              {canOpenLeads ? (
                <Button
                  size="small"
                  endIcon={<ArrowForwardRoundedIcon sx={{ fontSize: '16px !important' }} />}
                  onClick={() => navigate(`/app/leads?project=${project.id}`)}
                  sx={{ fontWeight: 600 }}
                >
                  Open leads
                </Button>
              ) : null}
              <Box sx={{ flex: 1 }} />
              {data?.can_create ? (
                <Tooltip title="Edit project">
                  <IconButton
                    size="small"
                    aria-label={`Edit ${project.name}`}
                    onClick={() => openEdit(project)}
                  >
                    <EditOutlinedIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              ) : null}
              {data?.can_create ? (
                <DeleteIconButton
                  onClick={() => askDelete(project)}
                  disabled={deleting}
                  tooltip={
                    project.lead_count > 0
                      ? 'This project has leads. Mark it inactive instead.'
                      : `Delete ${project.name}`
                  }
                />
              ) : null}
            </Stack>
          </Box>
        ))}
      </Box>
      )}

      <Dialog
        open={open}
        onClose={closeForm}
        fullScreen={phone}
        fullWidth
        maxWidth="sm"
        aria-labelledby="project-form-title"
      >
        <Box component="form" onSubmit={(event) => void onSubmit(event)} sx={{ display: 'flex', flexDirection: 'column', minHeight: phone ? '100%' : undefined }}>
          <DialogTitle id="project-form-title">{editing ? 'Edit project' : 'Create project'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <Typography color="text.secondary">
                {editing
                  ? 'Rename the project, change its business, update the description, or mark it inactive. The short code stays the same because lead numbers already use it.'
                  : 'Pick the business first. Creating the project assigns it to that business owner automatically.'}
              </Typography>
              <TextField
                id="project-name"
                label="Project name"
                value={name}
                required
                fullWidth
                autoFocus
                placeholder="Preschool"
                error={Boolean(fieldErrors.name)}
                helperText={fieldErrors.name}
                disabled={saving}
                onChange={(event) => setName(event.target.value)}
              />
              <TextField
                id="project-code"
                label="Short code"
                value={code}
                required
                fullWidth
                placeholder="PRESCHOOL"
                error={Boolean(fieldErrors.code)}
                helperText={fieldErrors.code || 'Used in the lead number. Letters, numbers, and hyphens.'}
                disabled={saving || Boolean(editing)}
                slotProps={{ htmlInput: { maxLength: 12, style: { textTransform: 'uppercase' } } }}
                onChange={(event) => setCode(cleanCode(event.target.value))}
              />
              {editing ? (
                <>
                  <TextField
                    id="project-description"
                    label="Description"
                    value={description}
                    fullWidth
                    multiline
                    minRows={2}
                    error={Boolean(fieldErrors.description)}
                    helperText={fieldErrors.description || 'Shown on the project card.'}
                    disabled={saving}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                  <TextField
                    id="project-status"
                    select
                    label="Status"
                    value={status}
                    required
                    fullWidth
                    disabled={saving}
                    helperText="Inactive projects stay off Leads, Pipeline, and Team until you turn them back on."
                    onChange={(event) => setStatus(event.target.value)}
                  >
                    <MenuItem value="active">Active</MenuItem>
                    <MenuItem value="inactive">Inactive</MenuItem>
                  </TextField>
                </>
              ) : null}
              <TextField
                id="project-business"
                select
                label="Assign to business"
                value={companyId}
                required
                fullWidth
                error={Boolean(fieldErrors.company_id)}
                helperText={
                  fieldErrors.company_id ||
                  (editing
                    ? 'Leads on this project move with it. The short code must be free in the new business.'
                    : 'The Business Owner of this organisation will see the project.')
                }
                disabled={saving || !data || data.companies.length === 0}
                onChange={(event) => setCompanyId(event.target.value)}
              >
                {(data?.companies ?? []).map((company) => (
                  <MenuItem key={company.id} value={company.id}>
                    {company.name}
                  </MenuItem>
                ))}
              </TextField>
              {editing ? null : (
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 1,
                  bgcolor: duplicate ? 'rgba(244,63,94,0.14)' : codeIsValid(code) ? 'rgba(16,185,129,0.14)' : 'rgba(120,150,255,0.03)',
                  color: duplicate ? 'error.main' : codeIsValid(code) ? 'success.main' : 'text.primary',
                }}
              >
                <Typography sx={{ fontWeight: 700, mb: 0.75 }}>What this creates</Typography>
                <Typography>
                  First lead number: <b>{preview}</b>
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                  {selectedCompany ? selectedCompany.name : 'Choose a business.'}
                </Typography>
                {duplicate ? (
                  <Typography color="error" sx={{ mt: 0.75 }}>
                    This business already has a project with that short code.
                  </Typography>
                ) : null}
              </Box>
              )}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2, flexDirection: { xs: 'column-reverse', sm: 'row' }, gap: 1 }}>
            <Button type="button" onClick={closeForm} disabled={saving} fullWidth={phone}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={saving || !data || (!editing && data.companies.length === 0)}
              fullWidth={phone}
            >
              {saving ? 'Saving…' : editing ? 'Save project' : 'Create project'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.name}?` : 'Delete project?'}
        description={
          deleteTarget && deleteTarget.lead_count > 0
            ? 'This project still has leads, so it cannot be deleted. Mark it inactive instead.'
            : 'This removes the project. It only works when the project has no leads.'
        }
        confirmLabel="Delete"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null)
        }}
        onConfirm={() => void confirmDelete()}
      />
    </Stack>
  )
}

function CodeTile({ project, size = 40 }: { project: ProjectItem; size?: number }) {
  const active = project.status === 'active'
  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: '14px',
        bgcolor: active ? '#050B1A' : 'rgba(255,255,255,0.1)',
        backgroundImage: 'none',
        color: active ? '#ffffff' : '#64779C',
        display: 'grid',
        placeItems: 'center',
        fontSize: size * 0.3,
        fontWeight: 650,
        letterSpacing: '0.02em',
        flexShrink: 0,
      }}
    >
      {project.code.slice(0, 2).toUpperCase()}
    </Box>
  )
}
