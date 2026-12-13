/** Shapes returned by GET /api/v1/reports. */
export type Totals = { leads: number; qualified: number; converted: number; revenue: number; avg_deal: number; conversion: number }
export type ProjectRow = { project_id: string; name: string; leads: number; qualified: number; converted: number; revenue: number; conversion: number }
export type PersonRow = { user_id: string; name: string; leads: number; converted: number; revenue: number }
export type TrendPoint = { label: string; start: string; revenue: number; converted: number }
export type Report = {
  date_from: string
  date_to: string
  previous_from: string
  previous_to: string
  company_id: string | null
  company_name: string | null
  bucket: string
  totals: Totals
  previous: Totals
  projects: ProjectRow[]
  people: PersonRow[]
  trend: TrendPoint[]
  companies: { id: string; name: string }[]
}
