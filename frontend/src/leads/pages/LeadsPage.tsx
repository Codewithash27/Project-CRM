import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined'
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined'
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined'
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import {
  Alert,
  Pagination,
  Box,
  Button,
  ButtonBase,
  InputBase,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { ColumnChooser } from '../../column-visibility/ColumnChooser'
import { buildGridTemplateFromColumns, gridMinWidthPx, type ColumnDef } from '../../column-visibility/definitions'
import { useColumnVisibility } from '../../column-visibility/useColumnVisibility'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { DeleteIconButton } from '../../components/common/DeleteIconButton'
import { ErrorAlert } from '../../components/common/ErrorAlert'
import { LoadingScreen } from '../../components/common/LoadingScreen'
import { columnHeaderSx } from '../../components/common/tableStyles'
import { toolbarIconSx, toolbarPrimarySx, searchBoxSx } from '../../components/common/toolbarStyles'
import { mono } from '../../theme/theme'
import { FollowupPlanSettingsDialog } from '../../followup-plan/FollowupPlanSettingsDialog'
import { FollowupPlanStep, loadFollowupPlan } from '../../followup-plan/plan'
import { isDuplicateBuiltinLeadField, resolveCallSummary } from '../../lead-fields/builtinLabels'
import { LeadFieldsManager } from '../../lead-fields/components/LeadFieldsManager'
import type { LeadField, LeadFieldList } from '../../lead-fields/types'
import { OPTION_TYPES } from '../../lead-fields/types'
import { ReminderLeadDrawer } from '../../reminders/components/ReminderLeadDrawer'
import { refreshReminderBadge } from '../../reminders/reminder-badge'
import { ApiError } from '../../services/api/errors'
import { api } from '../../services/api/client'
import { useAuth } from '../../store/auth-context'
import { formatDueLabel, formatEnquiryDate, localInputToIso } from '../lead-dates'
import {
  LEAD_PRIORITIES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  Lead,
  LeadList,
  LeadPriority,
  LeadProjectOption,
  LeadStatus,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  STATUS_LABEL,
  STATUS_TONE,
} from '../types'
import { FilterChip, MonoId, NameAvatar, PageTitle, TonePill, ViewTabs, glassSx } from '../../components/common/ui'
import { useLeadStatusCounts } from '../components/LeadInsights'

function ToneChip({ label, bg, color }: { label: string; bg?: string; color?: string }) {
  return <TonePill label={label} bg={bg} color={color} />
}

const leadCellSx = {
  gridColumn: { xs: '1', md: 'auto' },
  // Phones show a compact card (name, status, priority, follow-up); wide columns stay on desktop.
  display: { xs: 'none', md: 'block' },
  color: 'text.secondary',
  minWidth: 0,
} as const

type LeadForm = {
  project_id: string
  full_name: string
  mobile: string
  email: string
  city: string
  lead_source: string
  requirement: string
  enquiry_date: string
  reference_name: string
  call_summary: string
  status: LeadStatus
  priority: LeadPriority
  next_followup_at: string
  extra_values: Record<string, string | string[] | boolean>
}

function todayDateInput() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function blankForm(projectId = ''): LeadForm {
  return {
    project_id: projectId,
    full_name: '',
    mobile: '',
    email: '',
    city: '',
    lead_source: '',
    requirement: '',
    enquiry_date: todayDateInput(),
    reference_name: '',
    call_summary: '',
    status: 'new',
    priority: 'medium',
    next_followup_at: '',
    extra_values: {},
  }
}

function formatExtraDisplay(value: unknown): string {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—'
  return String(value)
}

export function LeadsPage() {
  const theme = useTheme()
  const phone = useMediaQuery(theme.breakpoints.down('sm'))
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const openLeadId = searchParams.get('open')
  const manageFieldsFromQuery = searchParams.get('manageFields') === '1'
  const openedFromQuery = useRef<string | null>(null)
  const loadSeq = useRef(0)
  const { user } = useAuth()
  const canCreate = Boolean(user?.permissions.includes('leads.create'))
  const canUpdate = Boolean(user?.permissions.includes('leads.update'))
  const canDelete = Boolean(user?.permissions.includes('leads.delete'))
  // Sees the whole business (owner) vs works only inside assigned projects (salesperson).
  const isOwner = user?.data_scope === 'all' && !user?.is_platform_admin
  const isSales = Boolean(user) && user?.data_scope !== 'all'

  const [items, setItems] = useState<Lead[]>([])
  const [projects, setProjects] = useState<LeadProjectOption[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [source, setSource] = useState('')
  const [projectFilter, setProjectFilter] = useState(() => searchParams.get('project') ?? '')
  const [page, setPage] = useState(1)
  const [saving, setSaving] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [drawerLeadId, setDrawerLeadId] = useState<string | null>(null)
  const [drawerFallback, setDrawerFallback] = useState<Lead | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [plan, setPlan] = useState<FollowupPlanStep[]>(() => loadFollowupPlan(user?.company_id))
  const [planOpen, setPlanOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importProjectId, setImportProjectId] = useState('')
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{
    created: number
    skipped: number
    errors: { row: number; message: string; name?: string | null; mobile?: string | null }[]
  } | null>(null)
  const [form, setForm] = useState<LeadForm>(blankForm())
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [projectFields, setProjectFields] = useState<LeadField[]>([])
  const [fieldsByProject, setFieldsByProject] = useState<Record<string, LeadField[]>>({})
  const [fieldsDrawerOpen, setFieldsDrawerOpen] = useState(false)
  const [manageProjectId, setManageProjectId] = useState('')
  const importInputRef = useRef<HTMLInputElement | null>(null)

  const columnFieldsUnion = useMemo(() => {
    const map = new Map<string, LeadField>()
    const source = projectFilter
      ? (fieldsByProject[projectFilter] ?? [])
      : Object.values(fieldsByProject).flat()
    for (const field of source) {
      if (
        field.is_active &&
        field.show_as_column &&
        !isDuplicateBuiltinLeadField(field.label, field.key) &&
        !map.has(field.key)
      ) {
        map.set(field.key, field)
      }
    }
    return [...map.values()].sort(
      (a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label),
    )
  }, [fieldsByProject, projectFilter])

  const extraColumnDefs = useMemo<ColumnDef[]>(
    () =>
      columnFieldsUnion.map((field) => ({
        key: `extra:${field.key}`,
        label: field.label,
        hideable: true,
        track: '120px',
      })),
    [columnFieldsUnion],
  )

  const {
    columns: columnDefs,
    visibility: columnVisibility,
    isVisible: isColumnVisible,
    toggle: toggleColumn,
    reset: resetColumns,
    gridTemplateXs: leadsGridXs,
    loadError: columnLoadError,
    saveError: columnSaveError,
    clearSaveError: clearColumnSaveError,
    clearLoadError: clearColumnLoadError,
  } = useColumnVisibility('leads', extraColumnDefs)

  const tableColumns = useMemo(
    () => (canDelete ? columnDefs : columnDefs.filter((col) => col.key !== 'actions')),
    [canDelete, columnDefs],
  )
  const tableGridMd = useMemo(
    () => buildGridTemplateFromColumns(tableColumns, columnVisibility),
    [tableColumns, columnVisibility],
  )
  const leadsMinWidth = useMemo(
    // 8px column gap, 12px side padding (see the row styles below).
    () => gridMinWidthPx(tableColumns, columnVisibility, 8) - 8,
    [tableColumns, columnVisibility],
  )

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 2200)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (columnSaveError) {
      setError("Couldn't save column preferences on this device. Layout kept; try again.")
      clearColumnSaveError()
    }
  }, [columnSaveError, clearColumnSaveError])

  useEffect(() => {
    if (columnLoadError) {
      setError('Column preferences could not be loaded. Showing all columns.')
      clearColumnLoadError()
    }
  }, [columnLoadError, clearColumnLoadError])

  const activeFields = useMemo(
    () =>
      projectFields.filter(
        (field) => field.is_active && !isDuplicateBuiltinLeadField(field.label, field.key),
      ),
    [projectFields],
  )

  function closeImportDialog() {
    if (importing) return
    setImportOpen(false)
    setImportFile(null)
    setImportResult(null)
    if (importInputRef.current) importInputRef.current.value = ''
  }

  const fetchFields = useCallback(async (selected: string) => {
    if (!selected) return [] as LeadField[]
    try {
      const result = await api.get<LeadFieldList>(`/api/v1/lead-fields?project_id=${selected}`)
      return result.data.items
    } catch {
      return [] as LeadField[]
    }
  }, [])

  const loadProjectFields = useCallback(
    async (selected: string) => {
      const items = await fetchFields(selected)
      setProjectFields(items)
      return items
    },
    [fetchFields],
  )

  const loadProjects = useCallback(async () => {
    try {
      const result = await api.get<{ items: LeadProjectOption[]; can_create: boolean }>('/api/v1/projects')
      setProjects(result.data.items)
      setProjectFilter((current) => current || result.data.items[0]?.id || '')
      return result.data.items
    } catch (requestError) {
      setProjects([])
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Could not load your projects. Refresh and try again.',
      )
      return [] as LeadProjectOption[]
    }
  }, [])

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    setError('')
    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      if (status) params.set('status', status)
      if (priority) params.set('priority', priority)
      if (source) params.set('source', source)
      if (projectFilter) params.set('project_id', projectFilter)
      params.set('limit', '100')
      const query = params.toString()
      const result = await api.get<LeadList>(`/api/v1/leads${query ? `?${query}` : ''}`)
      if (seq !== loadSeq.current) return
      setItems(result.data.items)
      setTotal(result.data.total)
    } catch (requestError) {
      if (seq !== loadSeq.current) return
      setError(requestError instanceof ApiError ? requestError.message : 'Could not load leads.')
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [priority, projectFilter, search, source, status])

  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load])

  useEffect(() => {
    setPage(1)
  }, [search, status, priority, source, projectFilter])

  const perPage = 12
  const pages = Math.max(1, Math.ceil(items.length / perPage))
  const pageSafe = Math.min(page, pages)
  const pageRows = items.slice((pageSafe - 1) * perPage, pageSafe * perPage)
  // Real per-status counts for the status tabs; refreshed whenever the list reloads.
  const statusCounts = useLeadStatusCounts(projectFilter, items)
  const showPagination = items.length > perPage

  const loadFieldsForProject = useCallback(
    async (projectId: string) => {
      if (!projectId) return
      const fields = await fetchFields(projectId)
      setFieldsByProject((current) => ({ ...current, [projectId]: fields }))
    },
    [fetchFields],
  )

  useEffect(() => {
    if (projectFilter) {
      void loadFieldsForProject(projectFilter)
      return
    }
    for (const project of projects) {
      void loadFieldsForProject(project.id)
    }
  }, [loadFieldsForProject, projectFilter, projects])

  const refreshFieldsAfterManage = useCallback(async () => {
    if (manageProjectId) {
      await loadFieldsForProject(manageProjectId)
    }
    if (form.project_id) {
      await loadProjectFields(form.project_id)
    }
  }, [form.project_id, loadFieldsForProject, loadProjectFields, manageProjectId])

  function subtitleFieldsForLead(lead: Lead): LeadField[] {
    if (!lead.project_id) return []
    return (fieldsByProject[lead.project_id] ?? []).filter(
      (field) =>
        field.is_active &&
        field.show_in_list &&
        !field.show_as_column &&
        !isDuplicateBuiltinLeadField(field.label, field.key),
    )
      .slice(0, 3)
  }

  function openFieldsDrawer(projectId?: string) {
    const next = projectId || projectFilter || projects[0]?.id || ''
    setManageProjectId(next)
    setFieldsDrawerOpen(true)
  }

  function closeFieldsDrawer() {
    setFieldsDrawerOpen(false)
    if (manageFieldsFromQuery) {
      const next = new URLSearchParams(searchParams)
      next.delete('manageFields')
      setSearchParams(next, { replace: true })
    }
  }

  useEffect(() => {
    if (!manageFieldsFromQuery || fieldsDrawerOpen) return
    if (projects.length === 0) return
    openFieldsDrawer(projectFilter || projects[0]?.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manageFieldsFromQuery, projects, projectFilter])

  async function openCreate() {
    const list = projects.length ? projects : await loadProjects()
    const first = list[0]?.id ?? ''
    setForm(blankForm(first))
    setFieldErrors({})
    await loadProjectFields(first)
    setCreateOpen(true)
  }

  // Sidebar "New lead" opens the create form via ?new=1.
  const newFromQuery = searchParams.get('new') === '1'
  useEffect(() => {
    if (!newFromQuery || !canCreate || projects.length === 0) return
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
    void openCreate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newFromQuery, canCreate, projects])

  function closeCreateDialog() {
    if (saving) return
    setCreateOpen(false)
  }

  useEffect(() => {
    setPlan(loadFollowupPlan(user?.company_id))
  }, [user?.company_id])

  const drawerLead = useMemo(() => {
    if (!drawerLeadId) return null
    return items.find((lead) => lead.id === drawerLeadId) ?? (drawerFallback?.id === drawerLeadId ? drawerFallback : null)
  }, [drawerFallback, drawerLeadId, items])

  const onDrawerChanged = useCallback(
    async (message: string) => {
      setNotice(message)
      await load()
      refreshReminderBadge()
    },
    [load],
  )

  function openLead(lead: Lead) {
    setDrawerLeadId(lead.id)
    setDrawerFallback(lead)
  }

  function closeLeadDrawer() {
    setDrawerLeadId(null)
    setDrawerFallback(null)
  }

  useEffect(() => {
    if (!openLeadId || loading || openedFromQuery.current === openLeadId) return

    let cancelled = false
    void (async () => {
      const match = items.find((lead) => lead.id === openLeadId)
      try {
        const lead =
          match ??
          (await api.get<Lead>(`/api/v1/leads/${openLeadId}`)).data
        if (cancelled) return
        openedFromQuery.current = openLeadId
        openLead(lead)
        navigate('/app/leads', { replace: true })
      } catch {
        if (!cancelled) {
          openedFromQuery.current = openLeadId
          navigate('/app/leads', { replace: true })
          setError('Could not open that lead.')
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [items, loading, navigate, openLeadId])

  function validate(): boolean {
    const next: Record<string, string> = {}
    if (!form.project_id) next.project_id = 'Choose which project this lead belongs to.'
    if (form.full_name.trim().length < 2) next.full_name = 'Enter the lead name.'
    const mobileDigits = form.mobile.replace(/\D+/g, '')
    if (!mobileDigits) next.mobile = 'Enter a mobile number.'
    else if (mobileDigits.length !== 10 && mobileDigits.length !== 12) {
      next.mobile = 'Mobile number must be 10 or 12 digits.'
    }
    if (!form.lead_source) next.lead_source = 'Choose a source.'
    if (!form.enquiry_date.trim()) next.enquiry_date = 'Choose the enquiry date.'
    const email = form.email.trim()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter a valid email address.'
    for (const field of activeFields) {
      if (!field.is_required) continue
      const value = form.extra_values[field.key]
      const empty =
        value == null ||
        value === '' ||
        (Array.isArray(value) && value.length === 0) ||
        (field.field_type === 'check' && value !== true)
      if (empty) next[`extra_values.${field.key}`] = `${field.label} is required.`
    }
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  function payloadFromForm() {
    const extras: Record<string, unknown> = {}
    for (const field of activeFields) {
      const value = form.extra_values[field.key]
      if (value === undefined || value === '') continue
      if (Array.isArray(value) && value.length === 0) continue
      extras[field.key] = field.field_type === 'number' && typeof value === 'string' && value.trim()
        ? Number(value)
        : value
    }
    return {
      project_id: form.project_id || null,
      full_name: form.full_name.trim(),
      mobile: form.mobile.replace(/\D+/g, ''),
      email: form.email.trim() || null,
      city: form.city.trim() || null,
      lead_source: form.lead_source || null,
      requirement: form.requirement.trim() || null,
      enquiry_date: form.enquiry_date.trim() || null,
      reference_name: form.reference_name.trim() || null,
      call_summary: form.call_summary.trim() || null,
      status: form.status,
      priority: form.priority,
      next_followup_at: form.next_followup_at.trim() ? localInputToIso(form.next_followup_at) : null,
      extra_values: extras,
    }
  }

  function setExtra(key: string, value: string | string[] | boolean) {
    setForm((current) => ({
      ...current,
      extra_values: { ...current.extra_values, [key]: value },
    }))
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post<Lead>('/api/v1/leads', payloadFromForm())
      setCreateOpen(false)
      setNotice('Lead created.')
      await load()
      await loadProjects()
      refreshReminderBadge()
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.details?.length) {
        const next: Record<string, string> = {}
        for (const detail of requestError.details) next[detail.field] = detail.message
        setFieldErrors(next)
      }
      setError(requestError instanceof ApiError ? requestError.message : 'Could not create lead.')
    } finally {
      setSaving(false)
    }
  }

  function formFields(disabled: boolean) {
    const selected = projects.find((project) => project.id === form.project_id)
    return (
      <Stack spacing={2} sx={{ pt: 0.5 }}>
        <TextField
          select
          label="Project"
          value={form.project_id}
          required
          fullWidth
          disabled={disabled || projects.length === 0}
          error={Boolean(fieldErrors.project_id)}
          helperText={
            fieldErrors.project_id ||
            (projects.length === 0
              ? 'No project assigned yet. Ask your business owner to assign you on Team.'
              : selected
                ? `Lead number will use ${selected.code}-…`
                : 'Which project did this enquiry come for?')
          }
          onChange={(event) => {
            const nextProject = event.target.value
            setForm((current) => ({ ...current, project_id: nextProject, extra_values: {} }))
            void loadProjectFields(nextProject)
          }}
        >
          {projects.map((project) => (
            <MenuItem key={project.id} value={project.id}>
              {project.name} ({project.code})
            </MenuItem>
          ))}
        </TextField>

        <TextField
          label="Lead name"
          value={form.full_name}
          required
          fullWidth
          autoFocus
          disabled={disabled}
          error={Boolean(fieldErrors.full_name)}
          helperText={fieldErrors.full_name}
          onChange={(event) => setForm((current) => ({ ...current, full_name: event.target.value }))}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Mobile"
            value={form.mobile}
            required
            fullWidth
            disabled={disabled}
            error={Boolean(fieldErrors.mobile)}
            helperText={fieldErrors.mobile || '10 or 12 digits only'}
            inputProps={{ inputMode: 'numeric', maxLength: 12, pattern: '[0-9]*' }}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D+/g, '').slice(0, 12)
              setForm((current) => ({ ...current, mobile: digits }))
              if (fieldErrors.mobile) {
                setFieldErrors((current) => {
                  const next = { ...current }
                  delete next.mobile
                  return next
                })
              }
            }}
          />
          <TextField
            label="Email"
            type="email"
            value={form.email}
            fullWidth
            disabled={disabled}
            error={Boolean(fieldErrors.email)}
            helperText={fieldErrors.email}
            onChange={(event) => {
              setForm((current) => ({ ...current, email: event.target.value }))
              if (fieldErrors.email) {
                setFieldErrors((current) => {
                  const next = { ...current }
                  delete next.email
                  return next
                })
              }
            }}
          />
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            select
            label="Source"
            value={form.lead_source}
            required
            fullWidth
            disabled={disabled}
            error={Boolean(fieldErrors.lead_source)}
            helperText={fieldErrors.lead_source || 'Where did this lead come from?'}
            onChange={(event) => setForm((current) => ({ ...current, lead_source: event.target.value }))}
          >
            {LEAD_SOURCES.map((item) => (
              <MenuItem key={item} value={item}>
                {item}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="City"
            value={form.city}
            fullWidth
            disabled={disabled}
            error={Boolean(fieldErrors.city)}
            helperText={fieldErrors.city}
            onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))}
          />
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Enquiry Date"
            type="date"
            value={form.enquiry_date}
            required
            fullWidth
            disabled={disabled}
            InputLabelProps={{ shrink: true }}
            error={Boolean(fieldErrors.enquiry_date)}
            helperText={fieldErrors.enquiry_date}
            onChange={(event) => setForm((current) => ({ ...current, enquiry_date: event.target.value }))}
          />
          <TextField
            label="Reference"
            value={form.reference_name}
            fullWidth
            disabled={disabled}
            placeholder="Who referred them?"
            error={Boolean(fieldErrors.reference_name)}
            helperText={fieldErrors.reference_name}
            onChange={(event) => setForm((current) => ({ ...current, reference_name: event.target.value }))}
          />
        </Stack>

        <TextField
          label="Requirement"
          value={form.requirement}
          fullWidth
          multiline
          minRows={2}
          disabled={disabled}
          placeholder="What are they looking for?"
          error={Boolean(fieldErrors.requirement)}
          helperText={fieldErrors.requirement}
          onChange={(event) => setForm((current) => ({ ...current, requirement: event.target.value }))}
        />

        <TextField
          label="Call Summary"
          value={form.call_summary}
          fullWidth
          multiline
          minRows={2}
          disabled={disabled}
          placeholder="Notes from the call"
          error={Boolean(fieldErrors.call_summary)}
          helperText={fieldErrors.call_summary}
          onChange={(event) => setForm((current) => ({ ...current, call_summary: event.target.value }))}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            select
            label="Status"
            value={form.status}
            fullWidth
            disabled={disabled}
            onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as LeadStatus }))}
          >
            {LEAD_STATUSES.map((item) => (
              <MenuItem key={item} value={item}>
                {STATUS_LABEL[item]}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Priority"
            value={form.priority}
            fullWidth
            disabled={disabled}
            onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value as LeadPriority }))}
          >
            {LEAD_PRIORITIES.map((item) => (
              <MenuItem key={item} value={item}>
                {PRIORITY_LABEL[item]}
              </MenuItem>
            ))}
          </TextField>
        </Stack>

        <TextField
          label="Next follow-up"
          type="datetime-local"
          value={form.next_followup_at}
          fullWidth
          disabled={disabled}
          InputLabelProps={{ shrink: true }}
          helperText="Optional — leave blank if no reminder yet. Blank leads show under Reminders → New leads."
          onChange={(event) => setForm((current) => ({ ...current, next_followup_at: event.target.value }))}
        />

        {activeFields.length ? (
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="subtitle2" color="text.secondary">
              Project fields{selected ? ` · ${selected.name}` : ''}
            </Typography>
            {activeFields.map((field) => {
              const errorKey = `extra_values.${field.key}`
              const value = form.extra_values[field.key]
              if (field.field_type === 'check') {
                return (
                  <FormControlLabel
                    key={field.id}
                    control={
                      <Checkbox
                        checked={value === true}
                        disabled={disabled}
                        onChange={(event) => setExtra(field.key, event.target.checked)}
                      />
                    }
                    label={
                      field.is_required ? (
                        <>
                          {field.label}{' '}
                          <Box component="span" sx={{ color: 'error.main' }}>
                            *
                          </Box>
                        </>
                      ) : (
                        field.label
                      )
                    }
                  />
                )
              }
              if (field.field_type === 'multi') {
                const selectedValues = Array.isArray(value) ? value : []
                return (
                  <TextField
                    key={field.id}
                    select
                    SelectProps={{ multiple: true }}
                    label={field.label}
                    value={selectedValues}
                    required={field.is_required}
                    fullWidth
                    disabled={disabled}
                    error={Boolean(fieldErrors[errorKey])}
                    helperText={fieldErrors[errorKey]}
                    onChange={(event) => {
                      const next = event.target.value
                      setExtra(field.key, typeof next === 'string' ? next.split(',') : next)
                    }}
                  >
                    {(field.options ?? []).map((option) => (
                      <MenuItem key={option} value={option}>
                        {option}
                      </MenuItem>
                    ))}
                  </TextField>
                )
              }
              if (OPTION_TYPES.has(field.field_type) || field.field_type === 'radio') {
                return (
                  <TextField
                    key={field.id}
                    select
                    label={field.label}
                    value={typeof value === 'string' ? value : ''}
                    required={field.is_required}
                    fullWidth
                    disabled={disabled}
                    error={Boolean(fieldErrors[errorKey])}
                    helperText={fieldErrors[errorKey]}
                    onChange={(event) => setExtra(field.key, event.target.value)}
                  >
                    {(field.options ?? []).map((option) => (
                      <MenuItem key={option} value={option}>
                        {option}
                      </MenuItem>
                    ))}
                  </TextField>
                )
              }
              return (
                <TextField
                  key={field.id}
                  label={field.label}
                  value={typeof value === 'string' || typeof value === 'number' ? String(value) : ''}
                  required={field.is_required}
                  fullWidth
                  disabled={disabled}
                  multiline={field.field_type === 'area'}
                  minRows={field.field_type === 'area' ? 2 : undefined}
                  type={
                    field.field_type === 'number'
                      ? 'number'
                      : field.field_type === 'email'
                        ? 'email'
                        : field.field_type === 'date'
                          ? 'date'
                          : field.field_type === 'url'
                            ? 'url'
                            : 'text'
                  }
                  InputLabelProps={field.field_type === 'date' ? { shrink: true } : undefined}
                  error={Boolean(fieldErrors[errorKey])}
                  helperText={fieldErrors[errorKey]}
                  onChange={(event) => setExtra(field.key, event.target.value)}
                />
              )
            })}
          </Stack>
        ) : null}
      </Stack>
    )
  }

  if (loading && items.length === 0 && projects.length === 0) return <LoadingScreen />

  const projectOptions = projects.map((project) => ({ value: project.id, label: project.name }))
  const filtersDisabled = !projectFilter
  const activeFilterCount = [search, priority, source].filter(Boolean).length

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1.75} sx={{ alignItems: 'center' }}>
        <PageTitle title="Leads" count={statusCounts?.total ?? total} subtitle="Track, nurture and convert your leads." />
        <Stack direction="row" spacing={0.75} sx={{ flexShrink: 0, alignItems: 'center', '& > span': { display: 'inline-flex' } }}>
          {canCreate ? (
            <Tooltip title="Import leads">
              <span>
                <IconButton
                  size="small"
                  aria-label="Import leads"
                  disabled={isSales && projects.length === 0}
                  onClick={() => {
                    setError('')
                    setNotice('')
                    setImportResult(null)
                    setImportFile(null)
                    if (importInputRef.current) importInputRef.current.value = ''
                    setImportProjectId(projectFilter || projects[0]?.id || '')
                    setImportOpen(true)
                  }}
                  sx={toolbarIconSx}
                >
                  <FileUploadOutlinedIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </span>
            </Tooltip>
          ) : null}
          <Tooltip
            title={
              projects.length === 0
                ? 'Assign a project first to manage fields'
                : projectFilter
                  ? 'Manage fields for the filtered project'
                  : 'Manage extra fields for a project'
            }
          >
            <span>
              <IconButton
                size="small"
                aria-label="Manage fields"
                disabled={projects.length === 0}
                onClick={() => openFieldsDrawer()}
                sx={toolbarIconSx}
              >
                <TuneOutlinedIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </span>
          </Tooltip>
          <ColumnChooser
            columns={tableColumns}
            visibility={columnVisibility}
            onToggle={toggleColumn}
            onReset={resetColumns}
          />
          {canCreate ? (
            <Tooltip title="Create lead">
              <span>
                <IconButton
                  size="small"
                  aria-label="Create lead"
                  disabled={isSales && projects.length === 0}
                  onClick={() => void openCreate()}
                  sx={toolbarPrimarySx}
                >
                  <AddOutlinedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
          ) : null}
        </Stack>
      </Stack>

      {isSales && projects.length === 0 ? (
        <Alert severity="warning">
          You are not assigned to any project yet. Ask your business owner to tick you on Team, then you can create leads here.
        </Alert>
      ) : null}

      {error ? <ErrorAlert message={error} /> : null}
      {notice ? <Alert severity="success">{notice}</Alert> : null}

      <ViewTabs
        label="Lead status"
        value={(status || 'ALL') as string}
        onChange={(next) => setStatus(next === 'ALL' ? '' : next)}
        options={[
          { value: 'ALL', label: 'All', count: statusCounts?.total },
          ...LEAD_STATUSES.map((item) => ({
            value: item as string,
            label: STATUS_LABEL[item],
            count: statusCounts?.byStatus[item],
          })),
        ]}
      />

      <Box sx={{ ...glassSx, borderRadius: '16px', overflow: 'hidden' }}>
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap', px: 1.5, py: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <FilterChip
            label="Project"
            icon={FolderOutlinedIcon}
            value={projectFilter}
            clearable={false}
            options={projects.length ? projectOptions : [{ value: '', label: 'No projects' }]}
            onChange={(next) => {
              setProjectFilter(next)
              const params = new URLSearchParams(searchParams)
              if (next) params.set('project', next)
              else params.delete('project')
              setSearchParams(params, { replace: true })
            }}
          />
          <Stack
            direction="row"
            spacing={0.75}
            sx={{ ...searchBoxSx, opacity: filtersDisabled ? 0.6 : 1 }}
          >
            <SearchRoundedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <InputBase
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, mobile or email…"
              disabled={filtersDisabled}
              inputProps={{ 'aria-label': 'Search leads' }}
              sx={{ flex: 1, fontSize: 13 }}
            />
          </Stack>
          <FilterChip
            label="Priority"
            value={priority}
            options={LEAD_PRIORITIES.map((item) => ({ value: item, label: PRIORITY_LABEL[item] }))}
            onChange={setPriority}
          />
          <FilterChip
            label="Source"
            value={source}
            options={LEAD_SOURCES.map((item) => ({ value: item, label: item }))}
            onChange={setSource}
          />
          {activeFilterCount > 0 ? (
            <ButtonBase
              onClick={() => {
                setSearch('')
                setPriority('')
                setSource('')
              }}
              sx={{ fontFamily: 'inherit', fontSize: 12.5, color: 'text.secondary', px: 1, height: 34, borderRadius: '10px', '&:hover': { color: 'text.primary', bgcolor: 'rgba(120,150,255,0.06)' } }}
            >
              Clear
            </ButtonBase>
          ) : null}
          <Box sx={{ flex: 1 }} />
          <Typography sx={{ fontSize: 12, color: 'text.secondary', fontVariantNumeric: 'tabular-nums', display: { xs: 'none', sm: 'block' } }}>
            {total} lead{total === 1 ? '' : 's'}
          </Typography>
        </Stack>
        {items.length === 0 ? (
          <Typography color="text.secondary" sx={{ p: 3 }}>
            {canCreate && projects.length
              ? `No leads yet on your projects. Create the first one for ${projects[0]?.name ?? 'a project'}.`
              : canCreate
                ? 'No leads yet. Get assigned to a project, then create the first one.'
                : 'No leads match these filters.'}
          </Typography>
        ) : (
          <Box sx={{ overflowX: { xs: 'visible', md: 'auto' } }}>
            <Box sx={{ minWidth: { md: leadsMinWidth } }}>
              <Box
                sx={{
                  display: { xs: 'none', md: 'grid' },
                  gridTemplateColumns: tableGridMd,
                  columnGap: 1,
                  alignItems: 'center',
                  px: 1.5,
                  py: 0.9,
                  bgcolor: 'rgba(8,18,40,0.55)',
                  borderBottom: '1px solid rgba(120,150,255,0.12)',
                }}
              >
                {tableColumns.map((col) =>
                  isColumnVisible(col.key) ? (
                    <Typography
                      key={col.key}
                      noWrap
                      sx={{ ...columnHeaderSx, textAlign: col.key === 'actions' ? 'right' : 'left' }}
                    >
                      {col.label}
                    </Typography>
                  ) : null,
                )}
              </Box>
              {pageRows.map((lead) => {
                const clickable = canUpdate || isOwner
                const statusTone = STATUS_TONE[lead.status] ?? { bg: 'rgba(120,150,255,0.06)', color: '#91A3C5' }
                const leadSubtitleFields = subtitleFieldsForLead(lead)
                const leadProjectFields = lead.project_id ? (fieldsByProject[lead.project_id] ?? []) : []
                const leadColumnKeys = new Set(
                  leadProjectFields.filter((field) => field.is_active && field.show_as_column).map((field) => field.key),
                )
                const requirement = (lead.requirement ?? '').replace(/\s+/g, ' ').trim()
                const callSummary = resolveCallSummary(lead.call_summary, lead.extra_values).replace(/\s+/g, ' ').trim()
                return (
                  <Box
                    key={lead.id}
                    onClick={() => {
                      if (clickable) openLead(lead)
                    }}
                    sx={{
                      display: { xs: 'flex', md: 'grid' },
                      flexWrap: 'wrap',
                      gap: { xs: 0.75, md: 0 },
                      gridTemplateColumns: {
                        xs: leadsGridXs,
                        md: tableGridMd,
                      },
                      columnGap: { xs: 0.75, md: 1 },
                      rowGap: 0.75,
                      alignItems: 'center',
                      position: 'relative',
                      px: 1.5,
                      py: 0.7,
                      borderBottom: '1px solid rgba(120,150,255,0.07)',
                      cursor: clickable ? 'pointer' : 'default',
                      transition: 'background-color .15s, box-shadow .15s',
                      '&:hover': {
                        bgcolor: 'rgba(22,139,255,0.07)',
                        boxShadow: 'inset 2px 0 0 #168BFF',
                      },
                    }}
                  >
                    {tableColumns.map((col) => {
                      if (!isColumnVisible(col.key)) return null
                      if (col.key === 'lead') {
                        return (
                          <Stack key={col.key} direction="row" spacing={1.25} sx={{ minWidth: 0, alignItems: 'center', width: { xs: '100%', md: 'auto' }, mb: { xs: 0.25, md: 0 } }}>
                          <NameAvatar name={lead.full_name} size={26} />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography fontWeight={500} noWrap sx={{ fontSize: '0.8125rem' }}>
                              {lead.full_name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" noWrap display="block" sx={{ lineHeight: 1.35 }}>
                              <MonoId>{lead.lead_number}</MonoId>
                              {lead.city ? ` · ${lead.city}` : ''}
                              {/* In-list fields share this one line; empty ones are skipped to keep rows short. */}
                              {leadSubtitleFields
                                .map((field) => ({ label: field.label, value: formatExtraDisplay(lead.extra_values?.[field.key]) }))
                                .filter((entry) => entry.value && entry.value !== '—')
                                .map((entry) => ` · ${entry.label}: ${entry.value}`)
                                .join('')}
                            </Typography>
                          </Box>
                          </Stack>
                        )
                      }
                      if (col.key === 'project') {
                        return (
                          <Typography key={col.key} variant="body2" noWrap sx={leadCellSx}>
                            {lead.project_name || '—'}
                          </Typography>
                        )
                      }
                      if (col.key === 'phone') {
                        return (
                          <Typography
                            key={col.key}
                            variant="body2"
                            noWrap
                            sx={{ ...leadCellSx, fontFamily: mono, fontSize: 12.5, color: 'text.primary' }}
                          >
                            {lead.mobile || '—'}
                          </Typography>
                        )
                      }
                      if (col.key === 'requirement') {
                        return (
                          <Tooltip key={col.key} title={requirement} disableHoverListener={!requirement}>
                            <Typography variant="body2" noWrap sx={leadCellSx}>
                              {requirement || '—'}
                            </Typography>
                          </Tooltip>
                        )
                      }
                      if (col.key === 'status') {
                        return (
                          <Box key={col.key} sx={{ gridColumn: { xs: '1', md: 'auto' } }}>
                            <ToneChip label={STATUS_LABEL[lead.status] ?? lead.status} {...statusTone} />
                          </Box>
                        )
                      }
                      if (col.key === 'priority') {
                        return (
                          <Box key={col.key} sx={{ gridColumn: { xs: '1', md: 'auto' } }}>
                            <ToneChip label={PRIORITY_LABEL[lead.priority]} {...PRIORITY_TONE[lead.priority]} />
                          </Box>
                        )
                      }
                      if (col.key === 'enquiry_date') {
                        return (
                          <Typography key={col.key} variant="body2" noWrap sx={leadCellSx}>
                            {formatEnquiryDate(lead.enquiry_date)}
                          </Typography>
                        )
                      }
                      if (col.key === 'follow_up') {
                        return (
                          <Stack
                            key={col.key}
                            direction="row"
                            spacing={0.75}
                            sx={{
                              alignItems: 'center',
                              gridColumn: { xs: '1', md: 'auto' },
                              fontSize: 13,
                              color: 'text.secondary',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <TodayOutlinedIcon sx={{ fontSize: 15, color: '#64779C' }} />
                            {formatDueLabel(lead.next_followup_at)}
                          </Stack>
                        )
                      }
                      if (col.key === 'source') {
                        return (
                          <Typography key={col.key} variant="body2" noWrap sx={leadCellSx}>
                            {lead.lead_source || '—'}
                          </Typography>
                        )
                      }
                      if (col.key === 'call_summary') {
                        return (
                          <Tooltip key={col.key} title={callSummary} disableHoverListener={!callSummary}>
                            <Typography variant="body2" noWrap sx={leadCellSx}>
                              {callSummary || '—'}
                            </Typography>
                          </Tooltip>
                        )
                      }
                      if (col.key.startsWith('extra:')) {
                        const fieldKey = col.key.slice('extra:'.length)
                        return (
                          <Typography key={col.key} variant="body2" noWrap sx={leadCellSx}>
                            {leadColumnKeys.has(fieldKey)
                              ? formatExtraDisplay(lead.extra_values?.[fieldKey])
                              : '—'}
                          </Typography>
                        )
                      }
                      return (
                        <Box
                          key={col.key}
                          sx={{
                            justifySelf: { xs: 'start', md: 'end' },
                            gridColumn: { xs: '1', md: 'auto' },
                          }}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {canDelete ? (
                            <DeleteIconButton
                              onClick={() => setDeleteTarget(lead)}
                              disabled={deleting}
                              tooltip={`Delete ${lead.full_name}`}
                            />
                          ) : null}
                        </Box>
                      )
                    })}
                  </Box>
                )
              })}
            </Box>
          </Box>
        )}

        <Stack direction="row" spacing={1} sx={{ px: 2, py: 1.25, alignItems: 'center', color: 'text.secondary', borderTop: '1px solid rgba(120,150,255,0.10)' }}>
          <Typography variant="body2" sx={{ flex: 1, fontVariantNumeric: 'tabular-nums' }}>
            {items.length
              ? `Showing ${(pageSafe - 1) * perPage + 1}–${(pageSafe - 1) * perPage + pageRows.length} of ${items.length} leads`
              : 'No leads'}
          </Typography>
          {showPagination ? (
            <Pagination
              count={pages}
              page={pageSafe}
              onChange={(_event, next) => setPage(next)}
              size="small"
              shape="rounded"
              siblingCount={phone ? 0 : 1}
              sx={{
                '& .MuiPaginationItem-root': { color: '#91A3C5', borderRadius: '8px', fontVariantNumeric: 'tabular-nums' },
                '& .MuiPaginationItem-root:hover': { bgcolor: 'rgba(22,139,255,0.10)', color: '#F4F7FF' },
                '& .MuiPaginationItem-root.Mui-selected': {
                  color: '#fff',
                  backgroundImage: 'linear-gradient(135deg, #168BFF 0%, #3D6BFF 100%)',
                  boxShadow: '0 6px 16px -8px rgba(22,139,255,0.9)',
                },
              }}
            />
          ) : null}
        </Stack>
      </Box>


      <Dialog
        open={importOpen}
        onClose={(_event, reason) => {
          if (reason === 'backdropClick' || reason === 'escapeKeyDown') return
          closeImportDialog()
        }}
        disableEscapeKeyDown
        fullScreen={phone}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1, py: 1.5 }}>
          <Box component="span" sx={{ flex: 1 }}>
            Import leads
          </Box>
          <IconButton
            aria-label="Close"
            color="error"
            onClick={closeImportDialog}
            edge="end"
            size="small"
            disabled={importing}
          >
            <CloseOutlinedIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: 0.5, pb: 1.5 }}>
          <Stack spacing={1.5} sx={{ pt: 0.5 }}>
            <Typography variant="caption" color="text.secondary">
              Upload .xlsx — headers match this project&apos;s fields.
            </Typography>
            <TextField
              select
              label="Project"
              value={importProjectId}
              onChange={(event) => setImportProjectId(event.target.value)}
              required
              fullWidth
              disabled={importing}
            >
              {projects.map((project) => (
                <MenuItem key={project.id} value={project.id}>
                  {project.name}
                </MenuItem>
              ))}
            </TextField>
            <input
              ref={importInputRef}
              type="file"
              accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              hidden
              onChange={(event) => {
                const next = event.target.files?.[0] ?? null
                setImportFile(next)
                setImportResult(null)
              }}
            />
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Button
                variant="outlined"
                onClick={() => importInputRef.current?.click()}
                disabled={importing}
              >
                Choose Excel file
              </Button>
              <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 260 }}>
                {importFile ? importFile.name : 'No file selected'}
              </Typography>
            </Stack>
            {importResult ? (
              <Stack spacing={1}>
                <Alert severity={importResult.created > 0 ? 'success' : 'warning'}>
                  Imported {importResult.created} lead(s)
                  {importResult.skipped ? `; skipped ${importResult.skipped}` : ''}.
                  {importResult.errors[0]
                    ? ` First error — row ${importResult.errors[0].row}${
                        importResult.errors[0].name ? ` (${importResult.errors[0].name})` : ''
                      }: ${importResult.errors[0].message}`
                    : ''}
                </Alert>
                {importResult.errors.length > 0 ? (
                  <Box
                    sx={{
                      maxHeight: 180,
                      overflow: 'auto',
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 1,
                      px: 1.5,
                      py: 1,
                    }}
                  >
                    {importResult.errors.map((item) => (
                      <Typography key={`${item.row}-${item.message}`} variant="body2" color="text.secondary">
                        Row {item.row}
                        {item.name ? ` (${item.name})` : ''}: {item.message}
                      </Typography>
                    ))}
                  </Box>
                ) : null}
              </Stack>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 1.5 }}>
          <Button color="error" onClick={closeImportDialog} disabled={importing}>
            Close
          </Button>
          <Button
            variant="contained"
            disabled={importing || !importProjectId || !importFile}
            onClick={() => {
              void (async () => {
                if (!importFile || !importProjectId) return
                setImporting(true)
                setError('')
                setNotice('')
                try {
                  const body = new FormData()
                  body.append('project_id', importProjectId)
                  body.append('file', importFile)
                  const result = await api.postForm<{
                    created: number
                    skipped: number
                    errors: { row: number; message: string; name?: string | null; mobile?: string | null }[]
                  }>('/api/v1/leads/import', body)
                  setImportResult(result.data)
                  const message =
                    result.message ||
                    `Imported ${result.data.created} lead(s)${
                      result.data.skipped ? `; skipped ${result.data.skipped}` : ''
                    }.`
                  // Full success: close dialog + short page toast. Partial: keep dialog open with row errors.
                  if (result.data.errors.length === 0) {
                    setImportOpen(false)
                    setImportFile(null)
                    setImportResult(null)
                    if (importInputRef.current) importInputRef.current.value = ''
                    setProjectFilter(importProjectId)
                    setNotice(message)
                  } else if (result.data.created > 0) {
                    setProjectFilter(importProjectId)
                  }
                  await load()
                  refreshReminderBadge()
                } catch (requestError) {
                  setError(
                    requestError instanceof ApiError
                      ? requestError.message
                      : 'Could not import leads. Check the file and try again.',
                  )
                } finally {
                  setImporting(false)
                }
              })()
            }}
          >
            {importing ? 'Importing…' : 'Import'}
          </Button>
        </DialogActions>
      </Dialog>

      <Drawer
        anchor="right"
        open={createOpen}
        onClose={(_event, reason) => {
          if (reason === 'backdropClick' || reason === 'escapeKeyDown') return
          closeCreateDialog()
        }}
        PaperProps={{
          sx: {
            width: { xs: '100%', sm: 480, md: 520 },
            boxSizing: 'border-box',
          },
        }}
      >
        <Box
          component="form"
          noValidate
          onSubmit={(event) => void onCreate(event)}
          sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}
        >
          <Stack
            direction="row"
            spacing={1}
            sx={{
              alignItems: 'center',
              px: 2,
              py: 1.5,
              borderBottom: '1px solid',
              borderColor: 'divider',
              position: 'sticky',
              top: 0,
              bgcolor: 'rgba(14,28,58,0.6)',
              zIndex: 1,
              flexShrink: 0,
            }}
          >
            <Typography sx={{ flex: 1, minWidth: 0 }} noWrap fontWeight={700} fontSize={18}>
              {form.full_name.trim() || 'Create lead'}
            </Typography>
            <IconButton
              type="button"
              aria-label="Close"
              color="error"
              onClick={(event) => {
                event.preventDefault()
                closeCreateDialog()
              }}
              size="small"
              disabled={saving}
            >
              <CloseOutlinedIcon fontSize="small" />
            </IconButton>
          </Stack>
          <Box sx={{ flex: '1 1 auto', overflowY: 'auto', px: 2, py: 2, minHeight: 0 }}>
            {formFields(saving)}
          </Box>
          <Stack
            direction="row"
            spacing={1}
            sx={{
              justifyContent: 'flex-end',
              px: 2,
              py: 1.5,
              borderTop: '1px solid',
              borderColor: 'divider',
              position: 'sticky',
              bottom: 0,
              bgcolor: 'rgba(14,28,58,0.6)',
              zIndex: 1,
              flexShrink: 0,
            }}
          >
            <Button
              type="button"
              onClick={(event) => {
                event.preventDefault()
                closeCreateDialog()
              }}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving || projects.length === 0}>
              Create
            </Button>
          </Stack>
        </Box>
      </Drawer>

      <ReminderLeadDrawer
        lead={drawerLead}
        canUpdate={canUpdate}
        canDelete={canDelete}
        plan={plan}
        onClose={closeLeadDrawer}
        onChanged={onDrawerChanged}
        onEditPlan={() => setPlanOpen(true)}
      />

      <FollowupPlanSettingsDialog
        open={planOpen}
        companyId={user?.company_id}
        onClose={() => setPlanOpen(false)}
        onSaved={setPlan}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.full_name}?`}
        description="Remove this lead from the project?"
        confirmLabel="Delete"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return
          const deletedId = deleteTarget.id
          const deletedName = deleteTarget.full_name
          setDeleting(true)
          try {
            await api.delete(`/api/v1/leads/${deletedId}`)
            if (drawerLeadId === deletedId) closeLeadDrawer()
            setDeleteTarget(null)
            setNotice(`Lead deleted · ${deletedName}`)
            await load()
            await loadProjects()
            refreshReminderBadge()
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Could not delete lead.')
          } finally {
            setDeleting(false)
          }
        }}
      />

      <Drawer
        anchor="right"
        open={fieldsDrawerOpen}
        onClose={(_event, reason) => {
          if (reason === 'backdropClick' || reason === 'escapeKeyDown') return
          closeFieldsDrawer()
        }}
        PaperProps={{
          sx: {
            width: { xs: '100%', sm: 560, md: 720 },
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{
            alignItems: 'center',
            px: 2,
            py: 1.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
            position: 'sticky',
            top: 0,
            bgcolor: 'rgba(14,28,58,0.6)',
            zIndex: 1,
            flexShrink: 0,
          }}
        >
          <Typography variant="h2" sx={{ flex: 1, fontSize: 20, fontWeight: 700 }}>
            Manage fields
          </Typography>
          <IconButton aria-label="Close manage fields" color="error" onClick={closeFieldsDrawer} size="small">
            <CloseOutlinedIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Box sx={{ flex: 1, overflowY: 'auto', px: 2, py: 1.5, minHeight: 0 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Active fields show on Create/Edit and Import. In list shows under the lead name (first 3). Separate column
            adds a real table column you can also toggle in the column chooser.
          </Typography>
          <LeadFieldsManager
            projectId={manageProjectId}
            projects={projects}
            showProjectSelector
            showTitle={false}
            onProjectChange={setManageProjectId}
            onChanged={() => void refreshFieldsAfterManage()}
          />
        </Box>
      </Drawer>
    </Stack>
  )
}
