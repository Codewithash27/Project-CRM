import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded'
import { Box, ButtonBase } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink, useLocation } from 'react-router-dom'

import { useAuth } from '../../store/auth-context'
import { isNavActive, visibleNav, type NavItem } from './nav'

/** Pages that matter most on a phone, in the order they show in the tab bar. */
const PHONE_FIRST = ['reminders', 'leads', 'pipeline', 'follow-ups', 'followUps', 'kpis', 'home', 'projects', 'businesses', 'users']

/** Bottom tab bar on phones: four main pages plus "More", which opens the full menu. */
export function MobileTabBar({ onMore }: { onMore: () => void }) {
  const { t } = useTranslation(['navigation'])
  const { user } = useAuth()
  const { pathname } = useLocation()
  const items = visibleNav(user?.roles ?? [], user?.permissions ?? [])
  const tabs: NavItem[] = [...items]
    .sort((a, b) => rank(a.id) - rank(b.id))
    .slice(0, 4)

  return (
    <Box
      component="nav"
      aria-label={t('navigation:mainNavigation')}
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1100,
        display: 'grid',
        gridTemplateColumns: `repeat(${tabs.length + 1}, 1fr)`,
        bgcolor: 'rgba(11,11,14,0.85)',
        backdropFilter: 'blur(16px)',
        borderTop: '1px solid',
        borderColor: 'divider',
        pb: 'env(safe-area-inset-bottom)',
      }}
    >
      {tabs.map((item) => {
        const Icon = item.icon
        const active = isNavActive(pathname, item)
        return (
          <ButtonBase
            key={item.id}
            component={RouterLink}
            to={item.path}
            aria-current={active ? 'page' : undefined}
            sx={tabSx(active)}
          >
            <Icon sx={{ fontSize: 21 }} />
            <Box component="span" sx={{ fontSize: 10.5, fontWeight: 500, lineHeight: 1.2 }}>
              {t(`navigation:items.${item.id}`)}
            </Box>
          </ButtonBase>
        )
      })}
      <ButtonBase onClick={onMore} aria-label={t('navigation:openMenu')} sx={tabSx(false)}>
        <MoreHorizRoundedIcon sx={{ fontSize: 21 }} />
        <Box component="span" sx={{ fontSize: 10.5, fontWeight: 500, lineHeight: 1.2 }}>
          More
        </Box>
      </ButtonBase>
    </Box>
  )
}

function rank(id: string) {
  const i = PHONE_FIRST.indexOf(id)
  return i === -1 ? 99 : i
}

function tabSx(active: boolean) {
  return {
    flexDirection: 'column',
    gap: '2px',
    height: 56,
    fontFamily: 'inherit',
    color: active ? '#8CC6FF' : '#64779C',
    '&:focus-visible': { outline: '2px solid #0F74E8', outlineOffset: -2 },
  } as const
}
