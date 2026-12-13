export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'in_progress'
  | 'qualified'
  | 'won'
  | 'lost'
  | 'nurture'
  | 'unqualified'
  | (string & {})
export type LeadPriority = 'low' | 'medium' | 'high'

export interface Lead {
  id: string
  company_id: string
  project_id: string | null
  project_name: string | null
  lead_number: string
  full_name: string
  mobile: string
  alternate_mobile: string | null
  email: string | null
  company_name: string | null
  city: string | null
  address: string | null
  requirement: string | null
  expected_value: string | null
  enquiry_date: string | null
  reference_name: string | null
  call_summary: string | null
  lead_source: string | null
  owner_id: string
  created_by_id: string
  status: LeadStatus
  priority: LeadPriority
  plan_step: string
  next_followup_at: string | null
  extra_values: Record<string, unknown>
  is_deleted: boolean
  created_at: string
  updated_at: string
}

export interface LeadProjectOption {
  id: string
  name: string
  code: string
  company_id: string
  company_name: string
}

export const LEAD_SOURCES = [
  'Website',
  'WhatsApp',
  'WhatsApp Ads',
  'Instagram',
  'Facebook',
  'Referral',
  'Reference',
  'Walk-in',
  'Phone call',
  'Google',
  'Campaign',
  'Other',
] as const

export interface LeadList {
  items: Lead[]
  total: number
}

export const LEAD_STATUSES: LeadStatus[] = [
  'new',
  'contacted',
  'in_progress',
  'qualified',
  'won',
  'lost',
  'nurture',
]
export const LEAD_PRIORITIES: LeadPriority[] = ['high', 'medium', 'low']

export const STATUS_LABEL: Record<string, string> = {
  new: 'New',
  contacted: 'Contacted',
  in_progress: 'In Progress',
  qualified: 'Qualified',
  won: 'Won',
  lost: 'Lost',
  nurture: 'Nurture',
  unqualified: 'Unqualified',
}

export const PRIORITY_LABEL: Record<LeadPriority, string> = {
  high: 'Hot',
  medium: 'Warm',
  low: 'Cold',
}

export const PRIORITY_TONE: Record<LeadPriority, { bg: string; color: string }> = {
  high: { bg: 'rgba(244,63,94,0.14)', color: '#fb7185' },
  medium: { bg: 'rgba(245,158,11,0.14)', color: '#fbbf24' },
  low: { bg: 'rgba(120,150,255,0.06)', color: '#91A3C5' },
}

export const STATUS_TONE: Record<string, { bg: string; color: string }> = {
  new: { bg: 'rgba(56,189,248,0.14)', color: '#7dd3fc' },
  contacted: { bg: 'rgba(22,139,255,0.16)', color: '#8CC6FF' },
  in_progress: { bg: 'rgba(245,158,11,0.14)', color: '#fcd34d' },
  qualified: { bg: 'rgba(20,184,166,0.14)', color: '#5eead4' },
  won: { bg: 'rgba(16,185,129,0.18)', color: '#6ee7b7' },
  lost: { bg: 'rgba(244,63,94,0.14)', color: '#fb7185' },
  nurture: { bg: 'rgba(168,85,247,0.14)', color: '#d8b4fe' },
  unqualified: { bg: 'rgba(120,150,255,0.06)', color: '#91A3C5' },
}
