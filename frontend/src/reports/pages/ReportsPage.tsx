/** Owner reports: pick a period, see revenue, deals won, conversion, by project and by person. */
import CurrencyRupeeIcon from '@mui/icons-material/CurrencyRupee'
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined'
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'
import DomainOutlinedIcon from '@mui/icons-material/DomainOutlined'
import DateRangeOutlinedIcon from '@mui/icons-material/DateRangeOutlined'
import PercentIcon from '@mui/icons-material/Percent'
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined'
import {
  Box,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'

import { ErrorAlert } from '../../components/common/ErrorAlert'
import { LoadingScreen } from '../../components/common/LoadingScreen'
import { toolbarIconSx, CONTROL_HEIGHT, CONTROL_RADIUS } from '../../components/common/toolbarStyles'
import { FilterChip, NameAvatar, PageTitle, SectionCard, StatCard, type Accent } from '../../components/common/ui'
import { ApiError } from '../../services/api/errors'
import { api } from '../../services/api/client'
import { useAuth } from '../../store/auth-context'
import type { Report, TrendPoint } from '../types'


type RangeKey = 'this_month' | 'last_month' | 'this_quarter' | 'last_30' | 'this_year' | 'custom'
const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_quarter', label: 'This quarter' },
  { value: 'last_30', label: 'Last 30 days' },
  { value: 'this_year', label: 'This year' },
  { value: 'custom', label: 'Custom dates' },
]

function toInput(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function rangeFor(key: Exclude<RangeKey, 'custom'>, today = new Date()): [string, string] {
  const y = today.getFullYear()
  const m = today.getMonth()
  switch (key) {
    case 'this_month':
      return [toInput(new Date(y, m, 1)), toInput(today)]
    case 'last_month':
      return [toInput(new Date(y, m - 1, 1)), toInput(new Date(y, m, 0))]
    case 'this_quarter':
      return [toInput(new Date(y, m - (m % 3), 1)), toInput(today)]
    case 'last_30':
      return [toInput(new Date(y, m, today.getDate() - 29)), toInput(today)]
    case 'this_year':
      return [toInput(new Date(y, 0, 1)), toInput(today)]
  }
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const count = new Intl.NumberFormat('en-IN')

function prettyDate(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** "+12% vs previous period" style hint; conversion compares percentage points. */
function changeHint(current: number, previous: number, points = false): string {
  if (points) {
    const diff = Math.round((current - previous) * 10) / 10
    if (diff === 0) return 'Same as previous period'
    return `${diff > 0 ? '+' : ''}${diff} pts vs previous period`
  }
  if (previous === 0) return current === 0 ? 'No change vs previous period' : 'Up from zero last period'
  const pct = Math.round(((current - previous) / previous) * 100)
  if (pct === 0) return 'Same as previous period'
  return `${pct > 0 ? '+' : ''}${pct}% vs previous period`
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadCsv(report: Report) {
  const lines: (string | number)[][] = [
    [`Lead report${report.company_name ? ` - ${report.company_name}` : ''}`],
    [`Reporting period: ${prettyDate(report.date_from)} - ${prettyDate(report.date_to)}`],
    [],
    ['Project', 'Leads', 'Qualified', 'Converted', 'Conversion %', 'Revenue'],
    ...report.projects.map((row) => [row.name, row.leads, row.qualified, row.converted, row.conversion, row.revenue]),
    ['Total', report.totals.leads, report.totals.qualified, report.totals.converted, report.totals.conversion, report.totals.revenue],
    [],
    ['Salesperson', 'Leads', 'Converted', 'Revenue'],
    ...report.people.map((row) => [row.name, row.leads, row.converted, row.revenue]),
  ]
  const body = lines.map((line) => line.map(csvCell).join(',')).join('\r\n')
  // BOM so Excel opens the file as UTF-8.
  const blob = new Blob(['﻿', body], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `lead-report_${report.date_from}_to_${report.date_to}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

const dateFieldSx = {
  width: { xs: '100%', sm: 150 },
  '& .MuiInputBase-root': { height: CONTROL_HEIGHT, borderRadius: CONTROL_RADIUS, fontSize: 13 },
}

const headCellSx = { color: '#91A3C5', fontWeight: 500, fontSize: 12, whiteSpace: 'nowrap' } as const
const numSx = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const
const totalRowSx = { '& td': { fontWeight: 700, color: '#F4F7FF', borderBottom: 0, bgcolor: 'rgba(22,139,255,0.08)' } }

function RevenueTrend({ points, bucket }: { points: TrendPoint[]; bucket: string }) {
  const max = Math.max(...points.map((point) => point.revenue), 0)
  const labelEvery = Math.max(1, Math.ceil(points.length / 10))
  if (max === 0) {
    return (
      <Typography sx={{ color: '#91A3C5', fontSize: 13, py: 5, textAlign: 'center' }}>
        No deals won in this period yet.
      </Typography>
    )
  }
  return (
    <Box>
      <Stack direction="row" alignItems="flex-end" spacing={0.5} sx={{ height: 180, pt: 1 }}>
        {points.map((point) => (
          <Tooltip
            key={point.start}
            title={`${bucket === 'week' ? 'Week of ' : ''}${point.label}: ${money.format(point.revenue)} · ${point.converted} won`}
          >
            <Box sx={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', cursor: 'default' }}>
              <Box
                sx={{
                  width: '100%',
                  height: point.revenue > 0 ? `${Math.max(4, (point.revenue / max) * 100)}%` : '2px',
                  borderRadius: '6px 6px 2px 2px',
                  background: point.revenue > 0 ? 'linear-gradient(180deg,#16D9FF,#168BFF 60%,#7652FF)' : 'rgba(120,150,255,0.18)',
                  boxShadow: point.revenue > 0 ? '0 0 12px rgba(22,139,255,0.35)' : 'none',
                  transition: 'filter .15s',
                  '&:hover': { filter: 'brightness(1.25)' },
                }}
              />
            </Box>
          </Tooltip>
        ))}
      </Stack>
      <Stack direction="row" spacing={0.5} sx={{ mt: 0.75 }}>
        {points.map((point, index) => (
          <Typography
            key={point.start}
            sx={{ flex: 1, fontSize: 10.5, color: '#64779C', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'visible' }}
          >
            {index % labelEvery === 0 ? point.label : ''}
          </Typography>
        ))}
      </Stack>
    </Box>
  )
}

export function ReportsPage() {
  const { user } = useAuth()
  const isAdmin = (user?.roles ?? []).includes('SUPER_ADMIN')
  const [range, setRange] = useState<RangeKey>('this_month')
  const [dateFrom, setDateFrom] = useState(() => rangeFor('this_month')[0])
  const [dateTo, setDateTo] = useState(() => rangeFor('this_month')[1])
  const [companyId, setCompanyId] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const seq = useRef(0)

  useEffect(() => {
    if (!dateFrom || !dateTo || dateFrom > dateTo) return
    const current = ++seq.current
    setError('')
    const params = new URLSearchParams({ date_from: dateFrom, date_to: dateTo })
    if (companyId) params.set('company_id', companyId)
    api
      .get<Report>(`/api/v1/reports?${params.toString()}`)
      .then((result) => {
        if (current === seq.current) setReport(result.data)
      })
      .catch((requestError: unknown) => {
        if (current !== seq.current) return
        setError(requestError instanceof ApiError ? requestError.message : 'Could not load the report.')
      })
      .finally(() => {
        if (current === seq.current) setLoading(false)
      })
  }, [companyId, dateFrom, dateTo])

  function pickRange(value: string) {
    const key = (value || 'this_month') as RangeKey
    setRange(key)
    if (key !== 'custom') {
      const [from, to] = rangeFor(key)
      setDateFrom(from)
      setDateTo(to)
    }
  }

  const cards = useMemo(() => {
    if (!report) return []
    const { totals, previous } = report
    return [
      { label: 'Revenue', value: money.format(totals.revenue), hint: changeHint(totals.revenue, previous.revenue), icon: CurrencyRupeeIcon, accent: 'blue' as Accent },
      { label: 'Deals won', value: count.format(totals.converted), hint: changeHint(totals.converted, previous.converted), icon: EmojiEventsOutlinedIcon, accent: 'mint' as Accent },
      { label: 'Avg deal size', value: money.format(totals.avg_deal), hint: changeHint(totals.avg_deal, previous.avg_deal), icon: ReceiptLongOutlinedIcon, accent: 'violet' as Accent },
      { label: 'Conversion', value: `${totals.conversion}%`, hint: changeHint(totals.conversion, previous.conversion, true), icon: PercentIcon, accent: 'cyan' as Accent },
    ]
  }, [report])

  if (loading && !report) return <LoadingScreen />

  const companyOptions = (report?.companies ?? []).map((company) => ({ value: company.id, label: company.name }))
  const topRevenue = Math.max(...(report?.people ?? []).map((person) => person.revenue), 0)

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
        <PageTitle
          title="Business Reports"
          subtitle={
            report
              ? `${report.company_name ? `${report.company_name} · ` : ''}${prettyDate(report.date_from)} – ${prettyDate(report.date_to)}`
              : 'Revenue, deals and conversion for any period.'
          }
        />
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ '& > span': { display: 'inline-flex' } }}>
          <FilterChip
            label="Period"
            icon={DateRangeOutlinedIcon}
            value={range}
            clearable={false}
            options={RANGE_OPTIONS}
            onChange={pickRange}
          />
          {isAdmin && companyOptions.length > 0 && (
            <FilterChip
              label="Business"
              icon={DomainOutlinedIcon}
              value={companyId || report?.company_id || ''}
              clearable={false}
              options={companyOptions}
              onChange={setCompanyId}
            />
          )}
          <Tooltip title="Download report (Excel / CSV)">
            <span>
              <IconButton aria-label="Download report" sx={toolbarIconSx} disabled={!report} onClick={() => report && downloadCsv(report)}>
                <FileDownloadOutlinedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      {range === 'custom' && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <TextField
            size="small"
            label="From"
            type="date"
            value={dateFrom}
            onChange={(event) => event.target.value && setDateFrom(event.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: dateTo } }}
            sx={dateFieldSx}
          />
          <TextField
            size="small"
            label="To"
            type="date"
            value={dateTo}
            onChange={(event) => event.target.value && setDateTo(event.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: dateFrom } }}
            sx={dateFieldSx}
          />
        </Stack>
      )}

      {error && <ErrorAlert message={error} />}

      {report && (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
            {cards.map((card) => (
              <StatCard key={card.label} label={card.label} value={card.value} hint={card.hint} icon={card.icon} accent={card.accent} />
            ))}
          </Box>

          <SectionCard
            title="Revenue trend"
            hint={`Won deals by ${report.bucket === 'week' ? 'week' : 'day'}, counted on the day they were won.`}
          >
            <RevenueTrend points={report.trend} bucket={report.bucket} />
          </SectionCard>

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 3fr) minmax(0, 2fr)' } }}>
            <SectionCard title="By project" hint="Leads that came in, got qualified and converted in this period." padded={false}>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={headCellSx}>Project</TableCell>
                      <TableCell sx={{ ...headCellSx, ...numSx }}>Leads</TableCell>
                      <TableCell sx={{ ...headCellSx, ...numSx }}>Qualified</TableCell>
                      <TableCell sx={{ ...headCellSx, ...numSx }}>Converted</TableCell>
                      <TableCell sx={{ ...headCellSx, ...numSx }}>Conv %</TableCell>
                      <TableCell sx={{ ...headCellSx, ...numSx }}>Revenue</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {report.projects.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} sx={{ color: '#91A3C5', textAlign: 'center', py: 4 }}>
                          No projects yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {report.projects.map((row) => (
                      <TableRow key={row.project_id} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{row.name}</TableCell>
                        <TableCell sx={numSx}>{count.format(row.leads)}</TableCell>
                        <TableCell sx={numSx}>{count.format(row.qualified)}</TableCell>
                        <TableCell sx={numSx}>{count.format(row.converted)}</TableCell>
                        <TableCell sx={numSx}>{row.conversion}%</TableCell>
                        <TableCell sx={{ ...numSx, color: row.revenue > 0 ? '#10D6A0' : undefined }}>{money.format(row.revenue)}</TableCell>
                      </TableRow>
                    ))}
                    {report.projects.length > 0 && (
                      <TableRow sx={totalRowSx}>
                        <TableCell>Total</TableCell>
                        <TableCell sx={numSx}>{count.format(report.totals.leads)}</TableCell>
                        <TableCell sx={numSx}>{count.format(report.totals.qualified)}</TableCell>
                        <TableCell sx={numSx}>{count.format(report.totals.converted)}</TableCell>
                        <TableCell sx={numSx}>{report.totals.conversion}%</TableCell>
                        <TableCell sx={numSx}>{money.format(report.totals.revenue)}</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </Box>
            </SectionCard>

            <SectionCard title="Top salespeople" hint="Ranked by revenue won in this period.">
              {report.people.length === 0 ? (
                <Typography sx={{ color: '#91A3C5', fontSize: 13, py: 3, textAlign: 'center' }}>No salesperson activity in this period.</Typography>
              ) : (
                <Stack spacing={1.5}>
                  {report.people.map((person, index) => (
                    <Stack key={person.user_id} direction="row" spacing={1.25} alignItems="center">
                      <Typography sx={{ width: 18, fontSize: 12, color: '#64779C', fontWeight: 700 }}>{index + 1}</Typography>
                      <NameAvatar name={person.name} size={30} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" justifyContent="space-between" spacing={1}>
                          <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600 }}>{person.name}</Typography>
                          <Typography sx={{ fontSize: 13.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{money.format(person.revenue)}</Typography>
                        </Stack>
                        <Box sx={{ mt: 0.5, height: 5, borderRadius: 3, bgcolor: 'rgba(120,150,255,0.12)', overflow: 'hidden' }}>
                          <Box
                            sx={{
                              height: '100%',
                              width: topRevenue > 0 ? `${(person.revenue / topRevenue) * 100}%` : 0,
                              background: 'linear-gradient(90deg,#168BFF,#16D9FF)',
                              borderRadius: 3,
                            }}
                          />
                        </Box>
                        <Typography sx={{ mt: 0.4, fontSize: 11.5, color: '#91A3C5' }}>
                          {count.format(person.leads)} leads · {count.format(person.converted)} won
                        </Typography>
                      </Box>
                    </Stack>
                  ))}
                </Stack>
              )}
            </SectionCard>
          </Box>
        </>
      )}
    </Stack>
  )
}
