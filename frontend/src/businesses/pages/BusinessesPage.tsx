import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { FormEvent, useCallback, useEffect, useState } from 'react'

import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { DeleteIconButton } from '../../components/common/DeleteIconButton'
import { ErrorAlert } from '../../components/common/ErrorAlert'
import { LoadingScreen } from '../../components/common/LoadingScreen'
import { ApiError } from '../../services/api/errors'
import { api } from '../../services/api/client'
import { ActionIcon, DataTable, Segmented, type Column } from '../../components/common/DataTable'
import { NameAvatar, PageTitle, Pill, StatCard } from '../../components/common/ui'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import DomainOutlinedIcon from '@mui/icons-material/DomainOutlined'
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded'
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined'
import PersonSearchOutlinedIcon from '@mui/icons-material/PersonSearchOutlined'
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined'
import WorkOutlineOutlinedIcon from '@mui/icons-material/WorkOutlineOutlined'

const PLANS = ['Free', 'Starter', 'Pro', 'Enterprise'] as const
const INDUSTRIES = [
  'Technology',
  'Education',
  'Food & Beverage',
  'Retail',
  'Healthcare',
  'Real Estate',
  'Manufacturing',
  'Services',
  'Other',
] as const

interface BusinessItem {
  id: string
  name: string
  status: string
  plan_label: string | null
  industry: string | null
  website: string | null
  email: string | null
  phone: string | null
  city: string | null
  address: string | null
  gst_number: string | null
  remarks: string | null
  user_count: number
  project_count: number
  team_count: number
  lead_count: number
  can_delete: boolean
}

interface BusinessList {
  can_manage: boolean
  items: BusinessItem[]
}

type FormMode = 'create' | 'edit'

type BusinessForm = {
  name: string
  industry: string
  website: string
  email: string
  phone: string
  city: string
  address: string
  gst_number: string
  remarks: string
  plan_label: string
  status: string
}

const emptyForm: BusinessForm = {
  name: '',
  industry: '',
  website: '',
  email: '',
  phone: '',
  city: '',
  address: '',
  gst_number: '',
  remarks: '',
  plan_label: 'Free',
  status: 'active',
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function isPhone(value: string) {
  return /^[+\d][\d\s\-()]{6,18}$/.test(value)
}

function isWebsite(value: string) {
  return /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/.test(value)
}

function isGst(value: string) {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value.toUpperCase().replace(/\s/g, ''))
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Typography
      variant="subtitle2"
      sx={{
        gridColumn: '1 / -1',
        mt: 0.5,
        mb: -0.5,
        color: 'text.secondary',
        fontWeight: 600,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        fontSize: 11,
      }}
    >
      {children}
    </Typography>
  )
}

export function BusinessesPage() {
  const theme = useTheme()
  const phone = useMediaQuery(theme.breakpoints.down('sm'))
  const [data, setData] = useState<BusinessList | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [mode, setMode] = useState<FormMode>('create')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<BusinessItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<BusinessItem | null>(null)
  const [form, setForm] = useState<BusinessForm>(emptyForm)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  const load = useCallback(async () => {
    setError('')
    async function fetchList() {
      return api.get<BusinessList>('/api/v1/businesses')
    }
    try {
      const result = await fetchList()
      setData(result.data)
    } catch (requestError) {
      // Backend --reload can drop one request; retry once before showing the banner.
      if (requestError instanceof ApiError && requestError.code === 'NETWORK_ERROR') {
        try {
          await new Promise((resolve) => window.setTimeout(resolve, 600))
          const result = await fetchList()
          setData(result.data)
          return
        } catch (retryError) {
          setError(retryError instanceof ApiError ? retryError.message : 'Something went wrong. Please try again.')
          return
        }
      }
      setError(requestError instanceof ApiError ? requestError.message : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function setField<K extends keyof BusinessForm>(key: K, value: BusinessForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function openCreate() {
    setMode('create')
    setEditing(null)
    setForm(emptyForm)
    setFieldErrors({})
    setOpen(true)
  }

  function openEdit(item: BusinessItem) {
    setMode('edit')
    setEditing(item)
    setForm({
      name: item.name,
      industry: item.industry ?? '',
      website: item.website ?? '',
      email: item.email ?? '',
      phone: item.phone ?? '',
      city: item.city ?? '',
      address: item.address ?? '',
      gst_number: item.gst_number ?? '',
      remarks: item.remarks ?? '',
      plan_label: item.plan_label && PLANS.includes(item.plan_label as (typeof PLANS)[number]) ? item.plan_label : 'Free',
      status: item.status === 'inactive' ? 'inactive' : 'active',
    })
    setFieldErrors({})
    setOpen(true)
  }

  function closeForm() {
    if (saving) return
    setOpen(false)
    setFieldErrors({})
  }

  function validate(): Record<string, string> {
    const next: Record<string, string> = {}
    if (form.name.trim().length < 2) next.name = 'Business name must be at least 2 characters.'
    if (form.industry && !INDUSTRIES.includes(form.industry as (typeof INDUSTRIES)[number])) {
      next.industry = 'Choose an industry from the list.'
    }
    if (form.email.trim() && !isEmail(form.email.trim())) next.email = 'Enter a valid business email.'
    if (form.phone.trim() && !isPhone(form.phone.trim())) next.phone = 'Enter a valid phone number.'
    if (form.website.trim() && !isWebsite(form.website.trim())) next.website = 'Enter a valid website such as example.com.'
    if (form.gst_number.trim() && !isGst(form.gst_number.trim())) next.gst_number = 'Enter a valid 15-character GSTIN.'
    if (!PLANS.includes(form.plan_label as (typeof PLANS)[number])) next.plan_label = 'Choose a plan.'
    return next
  }

  function payloadFromForm() {
    return {
      name: form.name.trim(),
      industry: form.industry.trim() || null,
      website: form.website.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      city: form.city.trim() || null,
      address: form.address.trim() || null,
      gst_number: form.gst_number.trim() || null,
      remarks: form.remarks.trim() || null,
      plan_label: form.plan_label,
      status: form.status,
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const next = validate()
    setFieldErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    setError('')
    setNotice('')
    const body = payloadFromForm()
    try {
      if (mode === 'create') {
        const result = await api.post<BusinessItem>('/api/v1/businesses', body)
        setNotice(result.message)
      } else if (editing) {
        const result = await api.patch<BusinessItem>(`/api/v1/businesses/${editing.id}`, body)
        setNotice(result.message)
      }
      setOpen(false)
      await load()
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
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await api.delete<Record<string, never>>(`/api/v1/businesses/${deleteTarget.id}`)
      setNotice(result.message)
      setDeleteTarget(null)
      await load()
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Something went wrong. Please try again.')
      setDeleteTarget(null)
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) return <LoadingScreen />

  const query = search.trim().toLowerCase()
  const allItems = data?.items ?? []
  const counts = {
    all: allItems.length,
    active: allItems.filter((item) => item.status === 'active').length,
    inactive: allItems.filter((item) => item.status !== 'active').length,
  }
  const rows = allItems.filter((item) => {
    if (statusFilter === 'active' && item.status !== 'active') return false
    if (statusFilter === 'inactive' && item.status === 'active') return false
    if (!query) return true
    return [item.name, item.industry, item.city, item.email, item.phone, item.plan_label]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query)
  })

  const columns: Column<BusinessItem>[] = [
    {
      key: 'name',
      label: 'Business',
      render: (item) => (
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <NameAvatar name={item.name} size={34} />
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600, fontSize: 13.5 }}>
              {item.name}
            </Typography>
            <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>
              {[item.industry, item.city].filter(Boolean).join(' · ') || 'No industry or city yet'}
            </Typography>
          </Box>
        </Stack>
      ),
    },
    {
      key: 'contact',
      label: 'Contact',
      hideBelow: 'lg',
      render: (item) =>
        item.email || item.phone ? (
          <Box sx={{ minWidth: 0 }}>
            {item.email ? (
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', fontSize: 12.5 }}>
                <MailOutlineRoundedIcon sx={{ fontSize: 14, color: 'text.secondary' }} />
                <span>{item.email}</span>
              </Stack>
            ) : null}
            {item.phone ? (
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', fontSize: 12.5, color: 'text.secondary' }}>
                <PhoneOutlinedIcon sx={{ fontSize: 14 }} />
                <span>{item.phone}</span>
              </Stack>
            ) : null}
          </Box>
        ) : (
          <Typography sx={{ fontSize: 12.5, color: 'text.disabled' }}>No contact yet</Typography>
        ),
    },
    {
      key: 'plan',
      label: 'Plan',
      render: (item) => <Pill label={item.plan_label || 'No plan'} tone={item.plan_label ? 'dark' : 'default'} />,
    },
    { key: 'users', label: 'Users', align: 'right', render: (item) => <Num value={item.user_count} /> },
    { key: 'projects', label: 'Projects', align: 'right', render: (item) => <Num value={item.project_count} /> },
    { key: 'leads', label: 'Leads', align: 'right', render: (item) => <Num value={item.lead_count} /> },
    {
      key: 'status',
      label: 'Status',
      render: (item) => (
        <Pill label={item.status === 'active' ? 'Active' : 'Inactive'} tone={item.status === 'active' ? 'good' : 'default'} dot />
      ),
    },
  ]

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <PageTitle eyebrow="Admin" title="Businesses" subtitle="Every business on Aadi CRM, its people and its plan." />
        {data?.can_manage ? <ActionIcon primary title="Create business" icon={AddRoundedIcon} onClick={openCreate} /> : null}
      </Stack>

      {notice ? <Alert severity="success">{notice}</Alert> : null}
      {error ? <ErrorAlert message={error} /> : null}

      <Box className="ink-stagger" sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
        <StatCard accent="blue" label="Businesses" value={String(counts.all)} hint={`${counts.active} active`} icon={DomainOutlinedIcon} />
        <StatCard label="Users" value={String(allItems.reduce((n, i) => n + i.user_count, 0))} hint="Across all businesses" icon={PeopleAltOutlinedIcon} accent="cyan" />
        <StatCard label="Projects" value={String(allItems.reduce((n, i) => n + i.project_count, 0))} hint="Lines of work" icon={WorkOutlineOutlinedIcon} accent="violet" />
        <StatCard label="Leads" value={String(allItems.reduce((n, i) => n + i.lead_count, 0))} hint="All time" icon={PersonSearchOutlinedIcon} accent="mint" />
      </Box>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(item) => item.id}
        onRowClick={data?.can_manage ? (item) => openEdit(item) : undefined}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search businesses…"
        filters={
          <Segmented
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'active', label: 'Active', count: counts.active },
              { value: 'inactive', label: 'Inactive', count: counts.inactive },
            ]}
          />
        }
        countLabel={`${rows.length} of ${counts.all}`}
        rowActions={(item) => (
          <>
            <ActionIcon title="Edit business" icon={EditOutlinedIcon} onClick={() => openEdit(item)} />
            <DeleteIconButton
              onClick={() => setDeleteTarget(item)}
              disabled={!item.can_delete}
              tooltip={item.can_delete ? 'Delete this empty business' : 'Remove users, projects, teams and leads first, or set inactive'}
            />
          </>
        )}
        mobileTitle={(item) => (
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <NameAvatar name={item.name} size={32} />
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 600, fontSize: 13.5 }}>
                {item.name}
              </Typography>
              <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>
                {item.user_count} users · {item.project_count} projects · {item.lead_count} leads
              </Typography>
            </Box>
          </Stack>
        )}
        mobileAside={(item) => <Pill label={item.status === 'active' ? 'Active' : 'Inactive'} tone={item.status === 'active' ? 'good' : 'default'} dot />}
        empty={{
          icon: DomainOutlinedIcon,
          title: query || statusFilter !== 'all' ? 'No business matches' : 'No business yet',
          hint: query || statusFilter !== 'all' ? 'Try another search or filter.' : 'Create the first one with full contact details.',
          action: data?.can_manage && !query ? <ActionIcon primary title="Create business" icon={AddRoundedIcon} onClick={openCreate} /> : undefined,
        }}
      />

      <Dialog open={open} onClose={closeForm} fullWidth maxWidth="md" fullScreen={phone}>
        <DialogTitle>{mode === 'create' ? 'Create business' : 'Edit business'}</DialogTitle>
        <Box component="form" onSubmit={onSubmit} noValidate>
          <DialogContent
            sx={{
              display: 'grid',
              gap: 2,
              pt: 1,
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
            }}
          >
            <Typography color="text.secondary" sx={{ gridColumn: '1 / -1' }}>
              Fill what a salesperson needs to call and follow up: who they are, how to reach them, where they sit, and
              GST if billed.
            </Typography>

            <SectionTitle>Identity</SectionTitle>
            <TextField
              label="Business name"
              value={form.name}
              required
              fullWidth
              error={Boolean(fieldErrors.name)}
              helperText={fieldErrors.name}
              disabled={saving}
              onChange={(event) => setField('name', event.target.value)}
              sx={{ gridColumn: { xs: '1 / -1', sm: '1 / -1' } }}
            />
            <TextField
              select
              label="Industry"
              value={form.industry}
              fullWidth
              error={Boolean(fieldErrors.industry)}
              helperText={fieldErrors.industry || 'Optional — helps segment accounts'}
              disabled={saving}
              onChange={(event) => setField('industry', event.target.value)}
            >
              <MenuItem value="">
                <em>Not set</em>
              </MenuItem>
              {INDUSTRIES.map((industry) => (
                <MenuItem key={industry} value={industry}>
                  {industry}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Website"
              value={form.website}
              fullWidth
              placeholder="https://company.com"
              error={Boolean(fieldErrors.website)}
              helperText={fieldErrors.website}
              disabled={saving}
              onChange={(event) => setField('website', event.target.value)}
            />

            <SectionTitle>Contact</SectionTitle>
            <TextField
              label="Business email"
              type="email"
              value={form.email}
              fullWidth
              error={Boolean(fieldErrors.email)}
              helperText={fieldErrors.email}
              disabled={saving}
              onChange={(event) => setField('email', event.target.value)}
            />
            <TextField
              label="Phone"
              value={form.phone}
              fullWidth
              placeholder="+91 98XXXXXXXX"
              error={Boolean(fieldErrors.phone)}
              helperText={fieldErrors.phone}
              disabled={saving}
              onChange={(event) => setField('phone', event.target.value)}
            />
            <TextField
              label="City"
              value={form.city}
              fullWidth
              error={Boolean(fieldErrors.city)}
              helperText={fieldErrors.city}
              disabled={saving}
              onChange={(event) => setField('city', event.target.value)}
            />
            <TextField
              label="GSTIN"
              value={form.gst_number}
              fullWidth
              placeholder="27AAAAA0000A1Z5"
              error={Boolean(fieldErrors.gst_number)}
              helperText={fieldErrors.gst_number || 'Optional for invoicing'}
              disabled={saving}
              onChange={(event) => setField('gst_number', event.target.value)}
            />
            <TextField
              label="Address"
              value={form.address}
              fullWidth
              multiline
              minRows={2}
              error={Boolean(fieldErrors.address)}
              helperText={fieldErrors.address}
              disabled={saving}
              onChange={(event) => setField('address', event.target.value)}
              sx={{ gridColumn: '1 / -1' }}
            />

            <SectionTitle>Account notes</SectionTitle>
            <TextField
              label="Remarks"
              value={form.remarks}
              fullWidth
              multiline
              minRows={3}
              placeholder="Decision maker, buying cycle, competitor, or handoff notes…"
              error={Boolean(fieldErrors.remarks)}
              helperText={fieldErrors.remarks}
              disabled={saving}
              onChange={(event) => setField('remarks', event.target.value)}
              sx={{ gridColumn: '1 / -1' }}
            />

            <SectionTitle>Subscription</SectionTitle>
            <TextField
              select
              label="Plan"
              value={form.plan_label}
              fullWidth
              error={Boolean(fieldErrors.plan_label)}
              helperText={fieldErrors.plan_label}
              disabled={saving}
              onChange={(event) => setField('plan_label', event.target.value)}
            >
              {PLANS.map((plan) => (
                <MenuItem key={plan} value={plan}>
                  {plan}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Status"
              value={form.status}
              fullWidth
              disabled={saving}
              onChange={(event) => setField('status', event.target.value)}
            >
              <MenuItem value="active">Active</MenuItem>
              <MenuItem value="inactive">Inactive</MenuItem>
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={closeForm} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving…' : mode === 'create' ? 'Create business' : 'Save changes'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete business?"
        description={
          <>
            Delete <strong>{deleteTarget?.name}</strong>? This only works when the business has no users, projects,
            teams, or leads.
          </>
        }
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </Stack>
  )
}

function Num({ value }: { value: number }) {
  return (
    <Typography component="span" sx={{ fontSize: 13, fontWeight: 550, fontVariantNumeric: 'tabular-nums', color: value ? 'text.primary' : 'text.disabled' }}>
      {value}
    </Typography>
  )
}
