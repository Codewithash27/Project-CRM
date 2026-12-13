import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

import type { LeadList } from '../../leads/types'
import { subscribeReminderBadge, subscribeReminderRefresh } from '../../reminders/reminder-badge'
import { api } from '../../services/api/client'

/**
 * Live count of due reminders (same rule as the Reminders page: has a follow-up date, not Won or Lost).
 * Shared by the sidebar badge and the top bar bell so both always show the same number.
 */
export function useReminderCount(enabled: boolean): number {
  const { pathname } = useLocation()
  const [count, setCount] = useState(0)
  const [override, setOverride] = useState<number | null>(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => subscribeReminderBadge(setOverride), [])
  useEffect(() => subscribeReminderRefresh(() => setRefresh((current) => current + 1)), [])

  useEffect(() => {
    if (!enabled) {
      setCount(0)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const result = await api.get<LeadList>('/api/v1/leads?limit=1&exclude_lost=true&has_followup=true')
        if (!cancelled) setCount(result.data.total)
      } catch {
        if (!cancelled) setCount(0)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [pathname, enabled, refresh])

  return enabled ? (override ?? count) : 0
}
