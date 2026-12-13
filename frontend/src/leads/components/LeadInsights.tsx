import { useEffect, useState } from 'react'

import { api } from '../../services/api/client'
import { LEAD_STATUSES, type LeadList } from '../types'

/** Real lead counts per status for one project (one small `limit=1` request per status). */
export type StatusCounts = { total: number; byStatus: Record<string, number> }

export function useLeadStatusCounts(projectId: string, refreshKey: unknown): StatusCounts | null {
  const [counts, setCounts] = useState<StatusCounts | null>(null)

  useEffect(() => {
    if (!projectId) {
      setCounts(null)
      return
    }
    let cancelled = false
    const base = `/api/v1/leads?limit=1&project_id=${projectId}`
    void (async () => {
      try {
        const [all, ...per] = await Promise.all([
          api.get<LeadList>(base),
          ...LEAD_STATUSES.map((status) => api.get<LeadList>(`${base}&status=${status}`)),
        ])
        if (cancelled) return
        const byStatus: Record<string, number> = {}
        LEAD_STATUSES.forEach((status, index) => {
          byStatus[status] = per[index].data.total
        })
        setCounts({ total: all.data.total, byStatus })
      } catch {
        if (!cancelled) setCounts(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [projectId, refreshKey])

  return counts
}
