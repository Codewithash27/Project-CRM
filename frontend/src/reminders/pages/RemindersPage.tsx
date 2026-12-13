import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import CheckIcon from '@mui/icons-material/Check'
import EventOutlinedIcon from '@mui/icons-material/EventOutlined'
import PhoneMissedOutlinedIcon from '@mui/icons-material/PhoneMissedOutlined'
import SnoozeOutlinedIcon from '@mui/icons-material/SnoozeOutlined'
import WhatsAppIcon from '@mui/icons-material/WhatsApp'
import {
  Alert,
  InputBase,
  Menu,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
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
import { Link as RouterLink } from 'react-router-dom'

import { ColumnChooser } from '../../column-visibility/ColumnChooser'
import { buildGridTemplateFromColumns, gridMinWidthPx } from '../../column-visibility/definitions'
import { useColumnVisibility } from '../../column-visibility/useColumnVisibility'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ErrorAlert } from '../../components/common/ErrorAlert'
import { LoadingScreen } from '../../components/common/LoadingScreen'
import { columnHeaderSx } from '../../components/common/tableStyles'
import { toolbarPrimarySx, searchBoxSx } from '../../components/common/toolbarStyles'
import { FollowupPlanSettingsDialog } from '../../followup-plan/FollowupPlanSettingsDialog'
import {
  CUSTOM_STEP,
  FollowupPlanStep,
  loadFollowupPlan,
} from '../../followup-plan/plan'
import {
  addDaysIso,
  dateInputToIsoNoon,
  FollowWhen,
  followWhen,
  formatDueLabel,
  isoToDateInput,
} from '../../leads/lead-dates'
import {
  Lead,
  LeadList,
  LeadPriority,
  LeadProjectOption,
  PRIORITY_LABEL,
} from '../../leads/types'
import { ApiError } from '../../services/api/errors'
import { api } from '../../services/api/client'
import { useAuth } from '../../store/auth-context'
import { ReminderLeadDrawer } from '../components/ReminderLeadDrawer'
import { SendTemplateDialog } from '../components/SendTemplateDialog'
import { setReminderBadge } from '../reminder-badge'
import { FilterChip, MonoId, NameAvatar, TonePill, ViewTabs, PageTitle, glassSx } from '../../components/common/ui'
import { mono } from '../../theme/theme'
import type { SvgIconComponent } from '@mui/icons-material'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined'
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import SwapVertRoundedIcon from '@mui/icons-material/SwapVertRounded'
import TaskAltRoundedIcon from '@mui/icons-material/TaskAltRounded'

type WhenFilter = 'ALL' | 'o' | 't' | 'u'
/** 'reminders' = leads with a reminder date; 'new' = new leads that have no reminder yet. */
type ReminderView = 'reminders' | 'new'

type SortBy = 'time' | 'pri' | 'name'

const WHEN_CHIP: Record<FollowWhen | 'n', { label: string; bg: string; color: string }> = {
  o: { label: 'Overdue', bg: 'rgba(244,63,94,0.14)', color: '#fb7185' },
  t: { label: 'Due today', bg: 'rgba(245,158,11,0.14)', color: '#fbbf24' },
  u: { label: 'Upcoming', bg: 'rgba(56,189,248,0.14)', color: '#38bdf8' },
  n: { label: 'No reminder', bg: 'rgba(120,150,255,0.06)', color: '#91A3C5' },
}

const PRI_TONE: Record<LeadPriority, { bg: string; color: string }> = {
  high: { bg: 'rgba(244,63,94,0.14)', color: '#fb7185' },
  medium: { bg: 'rgba(245,158,11,0.14)', color: '#fbbf24' },
  low: { bg: 'rgba(120,150,255,0.06)', color: '#C9D4EA' },
}

const PRI_RANK: Record<LeadPriority, number> = { high: 0, medium: 1, low: 2 }
const actionIconSx = {
  width: 28,
  height: 28,
  borderRadius: '6px',
  color: 'text.secondary',
  '&:hover': { bgcolor: 'rgba(120,150,255,0.06)', color: 'text.primary' },
} as const

type MoreItem = { label: string; icon: SvgIconComponent; onClick: () => void; danger?: boolean }

/** "⋯" menu for the less common row actions. */
function RowMoreMenu({ label, items, disabled }: { label: string; items: MoreItem[]; disabled?: boolean }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <>
      <Tooltip title="More">
        <span>
          <IconButton
            size="small"
            aria-label={`More actions for ${label}`}
            aria-haspopup="menu"
            disabled={disabled}
            onClick={(event) => setAnchor(event.currentTarget)}
            sx={actionIconSx}
          >
            <MoreHorizRoundedIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </span>
      </Tooltip>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {items.map((item) => {
          const Icon = item.icon
          return (
            <MenuItem
              key={item.label}
              onClick={() => {
                setAnchor(null)
                item.onClick()
              }}
              sx={item.danger ? { color: '#fb7185' } : undefined}
            >
              <Icon sx={{ fontSize: 17, mr: 1.25, color: item.danger ? '#fb7185' : '#64779C' }} />
              {item.label}
            </MenuItem>
          )
        })}
      </Menu>
    </>
  )
}

export function RemindersPage() {
  const theme = useTheme()
  const phone = useMediaQuery(theme.breakpoints.down('md'))
  const { user } = useAuth()
  const canUpdate = Boolean(user?.permissions.includes('leads.update'))
  const canCreate = Boolean(user?.permissions.includes('leads.create'))
  const {
    columns: columnDefs,
    visibility: columnVisibility,
    isVisible: isColumnVisible,
    toggle: toggleColumn,
    reset: resetColumns,
    gridTemplateXs: remindersGridXs,
    loadError: columnLoadError,
    saveError: columnSaveError,
    clearSaveError: clearColumnSaveError,
    clearLoadError: clearColumnLoadError,
  } = useColumnVisibility('reminders')

  const tableColumns = useMemo(
    () => (canUpdate ? columnDefs : columnDefs.filter((col) => col.key !== 'actions')),
    [canUpdate, columnDefs],
  )
  const remindersGridMd = useMemo(
    () => buildGridTemplateFromColumns(tableColumns, columnVisibility),
    [tableColumns, columnVisibility],
  )
  const remindersMinWidth = useMemo(
    () => gridMinWidthPx(tableColumns, columnVisibility),
    [tableColumns, columnVisibility],
  )

  const [leads, setLeads] = useState<Lead[]>([])
  const [projects, setProjects] = useState<LeadProjectOption[]>([])
  const [plan, setPlan] = useState<FollowupPlanStep[]>(() => loadFollowupPlan(user?.company_id))
  const [planOpen, setPlanOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [when, setWhen] = useState<WhenFilter>('ALL')
  const [view, setView] = useState<ReminderView>('reminders')
  const [projectId, setProjectId] = useState('')
  const loadSeq = useRef(0)
  const [priority, setPriority] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortBy>('time')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [addLeadId, setAddLeadId] = useState('')
  const [addDate, setAddDate] = useState(() => isoToDateInput(addDaysIso(null, 1)))
  const [addPriority, setAddPriority] = useState('')
  const [addNotes, setAddNotes] = useState('')
  const [rescheduleLead, setRescheduleLead] = useState<Lead | null>(null)
  const [rescheduleDate, setRescheduleDate] = useState(() => isoToDateInput(addDaysIso(null, 1)))
  const [drawerLeadId, setDrawerLeadId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null)
  const [sendLead, setSendLead] = useState<Lead | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    setPlan(loadFollowupPlan(user?.company_id))
  }, [user?.company_id])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 1600)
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

  const loadProjects = useCallback(async () => {
    const result = await api.get<{ items: LeadProjectOption[] }>('/api/v1/projects')
    setProjects(result.data.items)
    setProjectId((current) => current || result.data.items[0]?.id || '')
  }, [])

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    setError('')
    try {
      const params = new URLSearchParams({ limit: '500', exclude_lost: 'true' })
      if (projectId) params.set('project_id', projectId)
      const result = await api.get<LeadList>(`/api/v1/leads?${params}`)
      if (seq !== loadSeq.current) return
      setLeads(result.data.items)
    } catch (requestError) {
      if (seq !== loadSeq.current) return
      setError(requestError instanceof ApiError ? requestError.message : 'Could not load reminders.')
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    void loadProjects().catch(() => {
      /* projects dropdown stays empty */
    })
  }, [loadProjects])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load])

  const withFollowup = useMemo(
    () =>
      view === 'new'
        ? leads.filter((lead) => !lead.next_followup_at && lead.status === 'new')
        : leads.filter((lead) => Boolean(lead.next_followup_at)),
    [leads, view],
  )

  const viewCounts = useMemo(() => {
    const inProject = projectId ? leads.filter((lead) => lead.project_id === projectId) : leads
    return {
      reminders: inProject.filter((lead) => Boolean(lead.next_followup_at)).length,
      new: inProject.filter((lead) => !lead.next_followup_at && lead.status === 'new').length,
    }
  }, [leads, projectId])

  const whenCounts = useMemo(() => {
    const inProject = projectId ? leads.filter((lead) => lead.project_id === projectId) : leads
    const counts = { o: 0, t: 0, u: 0 }
    for (const lead of inProject) {
      if (!lead.next_followup_at) continue
      const bucket = followWhen(lead.next_followup_at)
      if (bucket && bucket in counts) counts[bucket as 'o' | 't' | 'u'] += 1
    }
    return counts
  }, [leads, projectId])

  const scopedFollowup = useMemo(() => {
    if (!projectId) return withFollowup
    return withFollowup.filter((lead) => lead.project_id === projectId)
  }, [projectId, withFollowup])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = scopedFollowup.filter((lead) => {
      const bucket = followWhen(lead.next_followup_at)
      if (view === 'reminders' && when !== 'ALL' && bucket !== when) return false
      if (priority && lead.priority !== priority) return false
      if (
        q &&
        ![
          lead.full_name,
          lead.mobile,
          lead.lead_number,
          lead.requirement,
          lead.city,
          lead.company_name,
          lead.project_name,
          lead.plan_step,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      ) {
        return false
      }
      return true
    })
    rows.sort((a, b) => {
      const rank = (p: LeadPriority) => PRI_RANK[p] ?? 1
      if (sort === 'name') return a.full_name.localeCompare(b.full_name)
      if (sort === 'pri') {
        return rank(a.priority) - rank(b.priority) || (a.next_followup_at ?? '').localeCompare(b.next_followup_at ?? '')
      }
      return (a.next_followup_at ?? '').localeCompare(b.next_followup_at ?? '') || rank(a.priority) - rank(b.priority)
    })
    return rows
  }, [priority, scopedFollowup, search, sort, view, when])

  const perPage = 21
  const pages = Math.max(1, Math.ceil(filtered.length / perPage))
  const pageSafe = Math.min(page, pages)
  const pageRows = filtered.slice((pageSafe - 1) * perPage, pageSafe * perPage)
  const showPagination = filtered.length > perPage

  useEffect(() => {
    setPage(1)
    setSelected([])
  }, [when, view, priority, search, sort, projectId])

  useEffect(() => {
    // The badge counts reminders only; the "new leads without reminder" view leaves it unchanged.
    if (loading || view === 'new') return
    setReminderBadge(filtered.length)
  }, [filtered.length, loading, view])

  useEffect(() => () => setReminderBadge(null), [])

  function toggleSelect(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  async function patchLead(id: string, body: Record<string, unknown>, okMessage: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.patch(`/api/v1/leads/${id}`, body)
      setNotice(okMessage)
      await load()
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not update reminder.')
    } finally {
      setSaving(false)
    }
  }

  function openLead(lead: Lead) {
    setDrawerLeadId(lead.id)
  }

  const drawerLead = useMemo(
    () => (drawerLeadId ? leads.find((item) => item.id === drawerLeadId) ?? null : null),
    [drawerLeadId, leads],
  )

  const onDrawerChanged = useCallback(
    async (message: string) => {
      setNotice(message)
      await load()
    },
    [load],
  )

  async function snoozeLead(lead: Lead) {
    await patchLead(
      lead.id,
      { next_followup_at: addDaysIso(lead.next_followup_at, 1) },
      `Snoozed ${lead.full_name} to tomorrow.`,
    )
  }

  async function markNoAnswer(lead: Lead) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/api/v1/leads/${lead.id}/calls`, { outcome: 'no_answer', summary: 'No answer' })
      await api.patch(`/api/v1/leads/${lead.id}`, { next_followup_at: addDaysIso(lead.next_followup_at, 1) })
      setNotice(`Marked no answer for ${lead.full_name}. Reminder moved to tomorrow.`)
      await load()
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not update reminder.')
    } finally {
      setSaving(false)
    }
  }

  async function saveReschedule(event: FormEvent) {
    event.preventDefault()
    if (!rescheduleLead || !rescheduleDate) {
      setError('Pick a due date.')
      return
    }
    const iso = dateInputToIsoNoon(rescheduleDate)
    if (!iso) {
      setError('Pick a valid due date.')
      return
    }
    await patchLead(rescheduleLead.id, { next_followup_at: iso }, `Rescheduled ${rescheduleLead.full_name}.`)
    setRescheduleLead(null)
  }

  async function snoozeSelected() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      for (const id of selected) {
        const lead = leads.find((item) => item.id === id)
        if (!lead?.next_followup_at) continue
        await api.patch(`/api/v1/leads/${id}`, { next_followup_at: addDaysIso(lead.next_followup_at, 1) })
      }
      setNotice(`${selected.length} reminder${selected.length === 1 ? '' : 's'} moved to tomorrow.`)
      setSelected([])
      await load()
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not snooze reminders.')
    } finally {
      setSaving(false)
    }
  }

  async function saveReminder(event: FormEvent) {
    event.preventDefault()
    if (!addLeadId || !addDate) {
      setError('Pick a lead and due date.')
      return
    }
    const iso = dateInputToIsoNoon(addDate)
    if (!iso) {
      setError('Pick a valid due date.')
      return
    }
    const body: Record<string, unknown> = { next_followup_at: iso, plan_step: CUSTOM_STEP }
    if (addPriority) body.priority = addPriority
    if (addNotes.trim()) {
      const lead = leads.find((item) => item.id === addLeadId)
      body.requirement = `${lead?.requirement ? `${lead.requirement}\n` : ''}Reminder: ${addNotes.trim()}`
    }
    await patchLead(addLeadId, body, 'Reminder saved.')
    setAddOpen(false)
    setAddNotes('')
  }

  const addLeadOptions = useMemo(() => {
    if (!projectId) return leads
    return leads.filter((lead) => lead.project_id === projectId)
  }, [leads, projectId])

  if (loading && leads.length === 0) return <LoadingScreen />

  if (!loading && leads.length === 0 && !projectId) {
    return (
      <Stack spacing={2}>
        {error ? <ErrorAlert message={error} /> : null}
        <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'rgba(14,28,58,0.6)', p: 3 }}>
          <Typography sx={{ mb: 1.5 }}>No leads yet.</Typography>
          {canCreate ? (
            <Button component={RouterLink} to="/app/leads" variant="contained">
              Create lead
            </Button>
          ) : null}
        </Box>
      </Stack>
    )
  }

  const tabValue = view === 'new' ? 'new' : when
  const projectOptions = projects.map((project) => ({ value: project.id, label: project.name }))

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <PageTitle title="Reminders" count={viewCounts.reminders} subtitle="Calls due now, overdue and coming up." />
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
          <ColumnChooser
            columns={columnDefs}
            visibility={columnVisibility}
            onToggle={toggleColumn}
            onReset={resetColumns}
          />
          {canUpdate ? (
            <Tooltip title="Add reminder">
              <IconButton size="small" aria-label="Add reminder" onClick={() => setAddOpen(true)} sx={toolbarPrimarySx}>
                <AddOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          ) : null}
        </Stack>
      </Stack>

      {error ? <ErrorAlert message={error} /> : null}
      {notice ? <Alert severity="success">{notice}</Alert> : null}

      <ViewTabs
        label="Reminder view"
        value={tabValue}
        onChange={(next) => {
          if (next === 'new') {
            setView('new')
          } else {
            setView('reminders')
            setWhen(next as WhenFilter)
          }
        }}
        options={[
          { value: 'ALL', label: 'All due', count: viewCounts.reminders },
          { value: 'o', label: 'Overdue', count: whenCounts.o, tone: 'attention' },
          { value: 't', label: 'Today', count: whenCounts.t },
          { value: 'u', label: 'Upcoming', count: whenCounts.u },
          { value: 'new', label: 'New leads', count: viewCounts.new },
        ]}
      />

      <Box sx={{ ...glassSx, borderRadius: '16px', overflow: 'hidden' }}>
        <Stack
          direction="row"
          useFlexGap
          spacing={0.75}
          sx={{ alignItems: 'center', flexWrap: 'wrap', px: 1.25, py: 1, borderBottom: '1px solid rgba(120,150,255,0.08)' }}
        >
          <FilterChip
            label="Project"
            icon={FolderOutlinedIcon}
            value={projectId}
            clearable={false}
            options={projects.length ? projectOptions : [{ value: '', label: 'No projects' }]}
            onChange={setProjectId}
          />
          <Stack
            direction="row"
            spacing={0.75}
            sx={{ ...searchBoxSx }}
          >
            <SearchRoundedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <InputBase
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search lead, mobile…"
              disabled={!projectId}
              inputProps={{ 'aria-label': 'Search reminders' }}
              sx={{ flex: 1, fontSize: 12.5 }}
            />
          </Stack>
          <FilterChip
            label="Priority"
            value={priority}
            options={[
              { value: 'high', label: 'Hot' },
              { value: 'medium', label: 'Warm' },
              { value: 'low', label: 'Cold' },
            ]}
            onChange={setPriority}
          />
          <Box sx={{ flex: 1 }} />
          <FilterChip
            label="Sort"
            icon={SwapVertRoundedIcon}
            value={sort}
            clearable={false}
            options={[
              { value: 'time', label: 'Due date' },
              { value: 'pri', label: 'Priority' },
              { value: 'name', label: 'Name' },
            ]}
            onChange={(next) => setSort(next as SortBy)}
          />
        </Stack>

        {selected.length > 0 && canUpdate ? (
          <Stack
            direction="row"
            spacing={1}
            sx={{ px: 2, py: 0.75, bgcolor: 'rgba(22,139,255,0.14)', borderBottom: '1px solid rgba(22,139,255,0.3)', alignItems: 'center' }}
          >
            <Typography variant="body2" sx={{ fontWeight: 500, color: '#8CC6FF', flex: 1 }}>
              {selected.length} selected
            </Typography>
            <Button size="small" disabled={saving} startIcon={<SnoozeOutlinedIcon />} onClick={() => void snoozeSelected()}>
              Snooze to tomorrow
            </Button>
            <Tooltip title="Clear selection">
              <IconButton size="small" aria-label="Clear selection" onClick={() => setSelected([])}>
                <CloseRoundedIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </Tooltip>
          </Stack>
        ) : null}

        {pageRows.length === 0 ? (
          <Stack spacing={0.75} sx={{ py: 7, alignItems: 'center', textAlign: 'center' }}>
            <Box sx={{ width: 40, height: 40, borderRadius: '10px', border: '1px solid rgba(120,150,255,0.14)', display: 'grid', placeItems: 'center', color: '#64779C' }}>
              <TaskAltRoundedIcon />
            </Box>
            <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{view === 'new' ? 'No new leads waiting' : 'All caught up'}</Typography>
            <Typography color="text.secondary" sx={{ fontSize: 13 }}>
              {view === 'new' ? 'Every new lead has a reminder.' : 'No reminders match these filters.'}
            </Typography>
          </Stack>
        ) : (
          <Box sx={{ overflowX: { xs: 'visible', md: 'auto' } }}>
          <Box sx={{ minWidth: { md: remindersMinWidth } }}>
            <Box
              sx={{
                display: { xs: 'none', md: 'grid' },
                gridTemplateColumns: remindersGridMd,
                columnGap: 1.25,
                alignItems: 'center',
                width: '100%',
                px: 2,
                py: 0.9,
                bgcolor: 'rgba(14,28,58,0.6)',
                borderBottom: '1px solid rgba(120,150,255,0.05)',
                minWidth: 0,
              }}
            >
              <Checkbox
                size="small"
                disabled={!canUpdate}
                checked={pageRows.length > 0 && pageRows.every((lead) => selected.includes(lead.id))}
                indeterminate={
                  pageRows.some((lead) => selected.includes(lead.id)) &&
                  !pageRows.every((lead) => selected.includes(lead.id))
                }
                onChange={() => {
                  const ids = pageRows.map((lead) => lead.id)
                  const allOn = ids.every((id) => selected.includes(id))
                  setSelected((current) =>
                    allOn ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])],
                  )
                }}
                inputProps={{ 'aria-label': 'Select all on page' }}
                sx={{ p: 0.25 }}
              />
              <Typography sx={columnHeaderSx}>Lead</Typography>
              {isColumnVisible('project') ? <Typography sx={columnHeaderSx}>Project</Typography> : null}
              {isColumnVisible('phone') ? <Typography sx={columnHeaderSx}>Phone</Typography> : null}
              {isColumnVisible('priority') ? <Typography sx={columnHeaderSx}>Priority</Typography> : null}
              {isColumnVisible('due') ? <Typography sx={columnHeaderSx}>Due</Typography> : null}
              {isColumnVisible('status') ? <Typography sx={columnHeaderSx}>Status</Typography> : null}
              {canUpdate ? <Typography sx={{ ...columnHeaderSx, textAlign: 'left' }}>Actions</Typography> : null}
            </Box>

            {pageRows.map((lead) => {
              const bucket = lead.next_followup_at ? (followWhen(lead.next_followup_at) ?? 'u') : 'n'
              const tone = WHEN_CHIP[bucket]
              const priorityKey: LeadPriority = lead.priority in PRI_TONE ? lead.priority : 'medium'
              const pri = PRI_TONE[priorityKey]
              const on = selected.includes(lead.id)
              return (
                <Box
                  key={lead.id}
                  onClick={() => openLead(lead)}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                      xs: remindersGridXs,
                      md: remindersGridMd,
                    },
                    columnGap: { xs: 1, md: 1.25 },
                    rowGap: 0.75,
                    alignItems: 'center',
                    width: '100%',
                    minWidth: 0,
                    px: 2,
                    py: 0.9,
                    borderBottom: '1px solid rgba(120,150,255,0.05)',
                    bgcolor: on ? 'rgba(22,139,255,0.14)' : 'transparent',
                    cursor: 'pointer',
                    '&:hover': { bgcolor: on ? 'rgba(22,139,255,0.14)' : 'rgba(120,150,255,0.03)' },
                    '& .row-more': { opacity: { md: 0 }, transition: 'opacity .12s' },
                    '&:hover .row-more, &:focus-within .row-more': { opacity: 1 },
                  }}
                >
                  <Checkbox
                    size="small"
                    checked={on}
                    disabled={!canUpdate}
                    onClick={(event) => event.stopPropagation()}
                    onChange={() => toggleSelect(lead.id)}
                    inputProps={{ 'aria-label': `Select ${lead.full_name}` }}
                    sx={{ p: 0.25 }}
                  />

                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <NameAvatar name={lead.full_name} size={26} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography noWrap sx={{ fontWeight: 500, fontSize: 13 }}>
                        {lead.full_name}
                      </Typography>
                      <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.35 }}>
                        <MonoId>{lead.lead_number}</MonoId>
                        {` · ${lead.requirement || 'Follow-up call'}`}
                      </Typography>
                    </Box>
                  </Stack>

                  {isColumnVisible('project') ? (
                    <Typography
                      variant="body2"
                      noWrap
                      sx={{
                        gridColumn: { xs: '2', md: 'auto' },
                        ml: { xs: '36px', md: 0 },
                        minWidth: 0,
                        color: 'text.secondary',
                      }}
                    >
                      {lead.project_name || '—'}
                    </Typography>
                  ) : null}
                  {isColumnVisible('phone') ? (
                    <Typography
                      variant="body2"
                      noWrap
                      sx={{
                        gridColumn: { xs: '2', md: 'auto' },
                        ml: { xs: '36px', md: 0 },
                        minWidth: 0,
                        fontFamily: mono,
                        fontSize: 12.5,
                      }}
                    >
                      {lead.mobile || '—'}
                    </Typography>
                  ) : null}
                  {isColumnVisible('priority') ? (
                    <Box sx={{ justifySelf: 'start', gridColumn: { xs: '2', md: 'auto' }, ml: { xs: '36px', md: 0 } }}>
                      <TonePill label={PRIORITY_LABEL[priorityKey]} bg={pri.bg} color={pri.color} />
                    </Box>
                  ) : null}
                  {isColumnVisible('due') ? (
                    <Stack
                      direction="row"
                      spacing={0.5}
                      sx={{
                        alignItems: 'center',
                        gridColumn: { xs: '2', md: 'auto' },
                        ml: { xs: '36px', md: 0 },
                        minWidth: 0,
                        color: bucket === 'o' ? '#fb7185' : bucket === 't' ? '#fbbf24' : '#C9D4EA',
                        fontWeight: 500,
                        fontSize: 12.5,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatDueLabel(lead.next_followup_at)}
                    </Stack>
                  ) : null}
                  {isColumnVisible('status') ? (
                    <Box sx={{ justifySelf: 'start', gridColumn: { xs: '2', md: 'auto' }, ml: { xs: '36px', md: 0 } }}>
                      <TonePill label={tone.label} bg={tone.bg} color={tone.color} />
                    </Box>
                  ) : null}

                  {canUpdate ? (
                    <Stack
                      direction="row"
                      spacing={0.25}
                      onClick={(event) => event.stopPropagation()}
                      sx={{
                        gridColumn: { xs: '2', md: 'auto' },
                        justifyContent: 'flex-start',
                        minWidth: 0,
                        ml: { xs: '36px', md: 0 },
                      }}
                    >
                      <Tooltip title="Log call">
                        <span>
                          <IconButton
                            size="small"
                            disabled={saving}
                            aria-label={`Write call summary ${lead.full_name}`}
                            onClick={() => openLead(lead)}
                            sx={{ ...actionIconSx, border: '1px solid rgba(22,139,255,0.35)', color: '#8CC6FF', '&:hover': { bgcolor: 'rgba(22,139,255,0.14)', color: '#8CC6FF' } }}
                          >
                            <CheckIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="No answer">
                        <span>
                          <IconButton
                            size="small"
                            disabled={saving}
                            aria-label={`No answer ${lead.full_name}`}
                            onClick={() => void markNoAnswer(lead)}
                            sx={actionIconSx}
                          >
                            <PhoneMissedOutlinedIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Snooze to tomorrow">
                        <span>
                          <IconButton
                            size="small"
                            disabled={saving}
                            aria-label={`Snooze ${lead.full_name}`}
                            onClick={() => void snoozeLead(lead)}
                            sx={actionIconSx}
                          >
                            <SnoozeOutlinedIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Box className="row-more">
                        <RowMoreMenu
                          label={lead.full_name}
                          disabled={saving}
                          items={[
                            { label: 'Send WhatsApp message', icon: WhatsAppIcon, onClick: () => setSendLead(lead) },
                            {
                              label: 'Reschedule',
                              icon: EventOutlinedIcon,
                              onClick: () => {
                                setRescheduleLead(lead)
                                setRescheduleDate(isoToDateInput(addDaysIso(lead.next_followup_at, 1)))
                              },
                            },
                            { label: 'Remove reminder', icon: DeleteOutlineRoundedIcon, danger: true, onClick: () => setDeleteTarget(lead) },
                          ]}
                        />
                      </Box>
                    </Stack>
                  ) : null}
                </Box>
              )
            })}
          </Box>
          </Box>
        )}

        <Stack direction="row" spacing={1} sx={{ px: 2, py: 1.5, alignItems: 'center', color: 'text.secondary' }}>
          <Typography variant="body2" sx={{ flex: 1 }}>
            Showing {pageRows.length} of {filtered.length} reminders
          </Typography>
          {showPagination ? (
            <>
              <Button
                size="small"
                disabled={pageSafe <= 1}
                onClick={() => setPage((current) => current - 1)}
                sx={{ minWidth: 32, height: 32, border: '1px solid rgba(120,150,255,0.14)', borderRadius: '8px' }}
              >
                ‹
              </Button>
              <Typography variant="body2">
                {pageSafe} / {pages}
              </Typography>
              <Button
                size="small"
                disabled={pageSafe >= pages}
                onClick={() => setPage((current) => current + 1)}
                sx={{ minWidth: 32, height: 32, border: '1px solid rgba(120,150,255,0.14)', borderRadius: '8px' }}
              >
                ›
              </Button>
            </>
          ) : null}
        </Stack>
      </Box>

      <Drawer
        anchor={phone ? 'bottom' : 'right'}
        open={addOpen}
        onClose={(_event, reason) => {
          if (reason === 'backdropClick' || reason === 'escapeKeyDown') return
          setAddOpen(false)
        }}
        PaperProps={{
          sx: {
            width: { xs: '100%', sm: 420 },
            maxHeight: { xs: '88vh', sm: '100%' },
            borderTopLeftRadius: { xs: 16, sm: 0 },
            borderTopRightRadius: { xs: 16, sm: 0 },
            p: 2.5,
          },
        }}
      >
        <Box component="form" onSubmit={(event) => void saveReminder(event)}>
          <Stack direction="row" sx={{ alignItems: 'center', mb: 1 }}>
            <Typography variant="h6" sx={{ flex: 1 }}>
              Add reminder
            </Typography>
            <IconButton aria-label="Close" color="error" onClick={() => setAddOpen(false)}>
              ✕
            </IconButton>
          </Stack>
          <Stack spacing={2}>
            <TextField
              select
              label="Related lead"
              required
              value={addLeadId}
              onChange={(event) => setAddLeadId(event.target.value)}
            >
              {addLeadOptions.map((lead) => (
                <MenuItem key={lead.id} value={lead.id}>
                  {lead.full_name} · {lead.lead_number}
                </MenuItem>
              ))}
            </TextField>
            <Stack direction="row" spacing={1.5}>
              <TextField
                label="Due date"
                type="date"
                required
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={addDate}
                onChange={(event) => setAddDate(event.target.value)}
              />
              <TextField
                select
                label="Priority"
                fullWidth
                value={addPriority}
                onChange={(event) => setAddPriority(event.target.value)}
              >
                <MenuItem value="">Keep current</MenuItem>
                <MenuItem value="high">Hot</MenuItem>
                <MenuItem value="medium">Warm</MenuItem>
                <MenuItem value="low">Cold</MenuItem>
              </TextField>
            </Stack>
            <TextField
              label="Notes"
              multiline
              minRows={3}
              value={addNotes}
              onChange={(event) => setAddNotes(event.target.value)}
            />
            <Stack direction="row" spacing={1}>
              <Button fullWidth onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button fullWidth type="submit" variant="contained" disabled={saving}>
                Save reminder
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Drawer>

      <Dialog
        open={Boolean(rescheduleLead)}
        onClose={(_event, reason) => {
          if (reason === 'backdropClick' || reason === 'escapeKeyDown') return
          setRescheduleLead(null)
        }}
        disableEscapeKeyDown
        fullWidth
        maxWidth="xs"
      >
        <Box component="form" onSubmit={(event) => void saveReschedule(event)}>
          <DialogTitle>Reschedule · {rescheduleLead?.full_name}</DialogTitle>
          <DialogContent>
            <TextField
              label="New due date"
              type="date"
              required
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={rescheduleDate}
              sx={{ mt: 1 }}
              onChange={(event) => setRescheduleDate(event.target.value)}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setRescheduleLead(null)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>
              Save date
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ReminderLeadDrawer
        lead={drawerLead}
        canUpdate={canUpdate}
        plan={plan}
        onClose={() => setDrawerLeadId(null)}
        onChanged={onDrawerChanged}
        onEditPlan={() => setPlanOpen(true)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove this reminder?"
        description={
          deleteTarget
            ? `Clear the reminder for ${deleteTarget.full_name}? The lead stays in the project.`
            : 'Clear this reminder? The lead stays in the project.'
        }
        confirmLabel="Remove reminder"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return
          const reminderId = deleteTarget.id
          const reminderName = deleteTarget.full_name
          setDeleting(true)
          try {
            await api.patch(`/api/v1/leads/${reminderId}`, { next_followup_at: null })
            setDeleteTarget(null)
            setNotice(`Reminder removed · ${reminderName}`)
            await load()
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Could not remove reminder.')
          } finally {
            setDeleting(false)
          }
        }}
      />

      <FollowupPlanSettingsDialog
        open={planOpen}
        companyId={user?.company_id}
        onClose={() => setPlanOpen(false)}
        onSaved={setPlan}
      />

      <SendTemplateDialog lead={sendLead} open={Boolean(sendLead)} onClose={() => setSendLead(null)} />
    </Stack>
  )
}
