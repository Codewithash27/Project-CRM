import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded'
import KeyboardReturnRoundedIcon from '@mui/icons-material/KeyboardReturnRounded'
import PersonSearchOutlinedIcon from '@mui/icons-material/PersonSearchOutlined'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { Box, ButtonBase, Dialog, InputBase, Stack, Typography } from '@mui/material'
import type { SvgIconComponent } from '@mui/icons-material'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../store/auth-context'
import { visibleNav } from './nav'

type Action = { key: string; label: string; hint: string; icon: SvgIconComponent; run: () => void }

export const ASSISTANT_OPEN_EVENT = 'crm-assistant:open'

/** Small keyboard chip, e.g. <Kbd>Ctrl K</Kbd>. */
export function Kbd({ children, dark = false }: { children: string; dark?: boolean }) {
  return (
    <Box
      component="kbd"
      sx={{
        fontFamily: 'inherit',
        fontSize: 11,
        fontWeight: 600,
        lineHeight: 1,
        px: 0.75,
        py: 0.5,
        borderRadius: '5px',
        border: '1px solid',
        borderColor: dark ? 'rgba(255,255,255,0.12)' : 'divider',
        bgcolor: 'rgba(120,150,255,0.06)',
        color: dark ? '#91A3C5' : 'text.secondary',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </Box>
  )
}

/** Ctrl+K: jump to any page the user can open, search leads, or open the assistant. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('navigation')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const items = useMemo(() => visibleNav(user?.roles ?? [], user?.permissions ?? []), [user])
  const canLeads = items.some((item) => item.id === 'leads')
  const canAsk = Boolean(user?.permissions.includes('leads.read'))

  const actions = useMemo<Action[]>(() => {
    const q = query.trim().toLowerCase()
    const pages: Action[] = items
      .map((item) => ({
        key: item.id,
        label: t(`items.${item.id}`),
        hint: t(`sections.${item.section}`),
        icon: item.icon,
        run: () => navigate(item.path),
      }))
      .filter((a) => !q || a.label.toLowerCase().includes(q))
    const extra: Action[] = []
    if (q && canLeads) {
      extra.push({
        key: 'search-leads',
        label: t('searchLeads', { q: query.trim() }),
        hint: t('items.leads'),
        icon: PersonSearchOutlinedIcon,
        run: () => navigate(`/app/leads?q=${encodeURIComponent(query.trim())}`),
      })
    }
    if (canAsk && (!q || 'ask assistant ai crm'.includes(q))) {
      extra.push({
        key: 'ask',
        label: t('askAssistant'),
        hint: 'AI',
        icon: InsightsRoundedIcon,
        run: () => window.dispatchEvent(new Event(ASSISTANT_OPEN_EVENT)),
      })
    }
    return [...pages, ...extra]
  }, [query, items, canLeads, canAsk, navigate, t])

  useEffect(() => {
    if (open) {
      setQuery('')
      setIndex(0)
    }
  }, [open])

  useEffect(() => setIndex(0), [query])

  function choose(action: Action | undefined) {
    if (!action) return
    onClose()
    action.run()
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      PaperProps={{ sx: { position: 'fixed', top: { xs: 16, sm: '12vh' }, m: { xs: 1.5, sm: 2 }, overflow: 'hidden' } }}
    >
      <Stack direction="row" alignItems="center" spacing={1.25} sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
        <SearchRoundedIcon sx={{ color: 'text.secondary', fontSize: 20 }} />
        <InputBase
          autoFocus
          fullWidth
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex((i) => Math.min(i + 1, actions.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              choose(actions[index])
            }
          }}
          placeholder={t('searchPlaceholder')}
          inputProps={{ 'aria-label': t('search') }}
          sx={{ fontSize: 15 }}
        />
        <Kbd>Esc</Kbd>
      </Stack>
      <Box role="listbox" sx={{ maxHeight: 380, overflowY: 'auto', p: 0.75 }}>
        {actions.length === 0 ? (
          <Typography sx={{ p: 3, textAlign: 'center', color: 'text.secondary', fontSize: 13 }}>{t('noMatches')}</Typography>
        ) : (
          actions.map((action, i) => {
            const Icon = action.icon
            const active = i === index
            return (
              <ButtonBase
                key={action.key}
                role="option"
                aria-selected={active}
                onMouseEnter={() => setIndex(i)}
                onClick={() => choose(action)}
                sx={{
                  width: '100%',
                  justifyContent: 'flex-start',
                  gap: 1.5,
                  px: 1.25,
                  py: 1,
                  borderRadius: '8px',
                  fontFamily: 'inherit',
                  bgcolor: active ? 'rgba(120,150,255,0.06)' : 'transparent',
                }}
              >
                <Box
                  sx={{
                    width: 30,
                    height: 30,
                    borderRadius: '8px',
                    display: 'grid',
                    placeItems: 'center',
                    bgcolor: active ? '#4f46e5' : 'rgba(120,150,255,0.06)',
                    color: active ? '#fff' : '#91A3C5',
                    transition: 'all .12s',
                  }}
                >
                  <Icon sx={{ fontSize: 17 }} />
                </Box>
                <Typography sx={{ flex: 1, textAlign: 'left', fontSize: 13.5, fontWeight: 500, color: 'text.primary' }}>
                  {action.label}
                </Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{action.hint}</Typography>
                {active ? <KeyboardReturnRoundedIcon sx={{ fontSize: 15, color: 'text.secondary' }} /> : null}
              </ButtonBase>
            )
          })
        )}
      </Box>
    </Dialog>
  )
}
