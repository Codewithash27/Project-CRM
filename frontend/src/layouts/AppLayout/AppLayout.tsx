import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import MenuOutlinedIcon from '@mui/icons-material/MenuOutlined'
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded'
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Button,
  ButtonBase,
  Drawer,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'

import { ease } from '../../theme/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'

import { roleLabel } from '../../access/role-label'
import { AiAssistant } from '../../assistant/AiAssistant'
import { useAuth } from '../../store/auth-context'
import { CommandPalette, Kbd } from './CommandPalette'
import { MobileTabBar } from './MobileTabBar'
import { SidebarNav } from './SidebarNav'
import { useReminderCount } from './useReminderCount'
import { isNavActive, primaryRole, visibleNav } from './nav'

const EXPANDED = 224
const COLLAPSED = 60

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'A'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function pageFromPath(pathname: string) {
  const part = pathname.split('/').filter(Boolean)[1] ?? ''
  return part.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}

export function AppLayout() {
  const { t } = useTranslation(['navigation', 'auth', 'access'])
  const theme = useTheme()
  const desktop = useMediaQuery(theme.breakpoints.up('md'))
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [accountAnchor, setAccountAnchor] = useState<null | HTMLElement>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const sidebarWidth = desktop && collapsed ? COLLAPSED : EXPANDED
  const leadRole = primaryRole(user?.roles ?? [])
  const { pathname } = useLocation()
  const navItems = visibleNav(user?.roles ?? [], user?.permissions ?? [])
  const current = navItems.find((item) => isNavActive(pathname, item))
  const showReminders = navItems.some((item) => item.id === 'reminders')
  const dueCount = useReminderCount(showReminders)
  
  async function onLogout() {
    setAccountAnchor(null)
    await logout()
    navigate('/login', { replace: true })
  }

  const drawerPaper = {
    width: sidebarWidth,
    boxSizing: 'border-box' as const,
    color: '#ffffff',
    background: 'linear-gradient(180deg, #081A33 0%, #071426 45%, #06101F 100%)',
    borderRight: '1px solid rgba(120,150,255,0.06)',
    overflowX: 'hidden' as const,
  }

  return (
    <Box sx={{ display: 'flex', height: '100dvh', overflow: 'hidden', bgcolor: 'background.default' }}>
      <Button
        href="#main-content"
        sx={{
          position: 'absolute',
          left: 16,
          top: -48,
          zIndex: theme.zIndex.tooltip + 1,
          '&:focus': { top: 16 },
        }}
      >
        {t('navigation:skipToContent')}
      </Button>

      <Drawer
        variant="temporary"
        open={mobileOpen && !desktop}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': { ...drawerPaper, width: EXPANDED },
        }}
      >
        <SidebarNav
          collapsed={false}
          showCollapse={false}
          onNavigate={() => setMobileOpen(false)}
          onLogout={() => void onLogout()}
        />
      </Drawer>

      <Drawer
        variant="permanent"
        open
        sx={{
          display: { xs: 'none', md: 'block' },
          width: sidebarWidth,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            ...drawerPaper,
            transition: theme.transitions.create('width', { duration: 180 }),
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          },
        }}
      >
        <SidebarNav
          collapsed={collapsed}
          showCollapse
          onToggleCollapse={() => setCollapsed((value) => !value)}
          onLogout={() => void onLogout()}
        />
      </Drawer>

      <Stack sx={{ position: 'relative', flex: 1, minWidth: 0, height: '100dvh', overflow: 'clip', bgcolor: 'background.default', isolation: 'isolate' }}>
        {/* Aurora: soft blue / violet light drifting slowly behind the top of every page. */}
        <Box
          aria-hidden
          sx={{
            position: 'absolute',
            inset: '-25% -10% auto -10%',
            height: 560,
            zIndex: -1,
            pointerEvents: 'none',
            opacity: 0.7,
            filter: 'blur(50px)',
            background: [
              'radial-gradient(40% 55% at 25% 30%, rgba(22,139,255,0.35) 0%, transparent 70%)',
              'radial-gradient(35% 50% at 70% 20%, rgba(118,82,255,0.30) 0%, transparent 70%)',
              'radial-gradient(25% 40% at 95% 55%, rgba(22,217,255,0.16) 0%, transparent 70%)',
            ].join(', '),
            animation: `auroraDrift 24s ${ease} infinite`,
          }}
        />
        <Box
          aria-hidden
          sx={{
            position: 'absolute',
            inset: 0,
            zIndex: -1,
            pointerEvents: 'none',
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(70% 45% at 50% 0%, black 0%, transparent 100%)',
          }}
        />
        <AppBar
          position="static"
          color="inherit"
          elevation={0}
          sx={{
            bgcolor: 'rgba(5,11,26,0.55)',
            backdropFilter: 'saturate(160%) blur(16px)',
            borderBottom: '1px solid',
            borderColor: 'divider',
            zIndex: 2,
          }}
        >
          <Toolbar sx={{ gap: 1.25, minHeight: { xs: 56, md: 60 }, px: { xs: 1, sm: 2.5 } }}>
            <IconButton
              edge="start"
              aria-label={mobileOpen ? t('navigation:closeMenu') : t('navigation:openMenu')}
              onClick={() => setMobileOpen((open) => !open)}
              sx={{ display: { md: 'none' } }}
            >
              {mobileOpen ? <CloseOutlinedIcon /> : <MenuOutlinedIcon />}
            </IconButton>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0, flex: 1 }}>
              <Typography noWrap sx={{ fontSize: '0.8125rem', color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}>
                {t('auth:appName')}
              </Typography>
              <Typography aria-hidden sx={{ color: 'divider', display: { xs: 'none', sm: 'block' } }}>
                /
              </Typography>
              <Typography noWrap sx={{ fontSize: '0.8125rem', fontWeight: 500, color: 'text.primary' }}>
                {current ? t(`navigation:items.${current.id}`) : pageFromPath(pathname) || t('auth:appName')}
              </Typography>
            </Stack>
            <ButtonBase
              onClick={() => setPaletteOpen(true)}
              aria-label={t('navigation:search')}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                pl: 1.25,
                pr: { xs: 1.25, sm: 0.75 },
                height: 34,
                width: { xs: 36, sm: 240, lg: 340 },
                justifyContent: { xs: 'center', sm: 'flex-start' },
                borderRadius: '10px',
                border: '1px solid',
                borderColor: 'rgba(120,150,255,0.18)',
                bgcolor: 'rgba(10,22,48,0.6)',
                color: 'text.secondary',
                fontFamily: 'inherit',
                fontSize: 13,
                transition: 'border-color .15s, background-color .15s',
                '&:hover': { borderColor: 'rgba(22,139,255,0.45)', bgcolor: 'rgba(14,30,64,0.8)', boxShadow: '0 0 0 3px rgba(22,139,255,0.10)' },
                '&:focus-visible': { outline: '2px solid #0F74E8', outlineOffset: 2 },
              }}
            >
              <SearchRoundedIcon sx={{ fontSize: 18 }} />
              <Box component="span" sx={{ flex: 1, textAlign: 'left', display: { xs: 'none', sm: 'block' } }}>
                {t('navigation:search')}…
              </Box>
              <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                <Kbd>Ctrl K</Kbd>
              </Box>
            </ButtonBase>
            {showReminders ? (
              <Tooltip title={dueCount ? `${dueCount} due reminders` : 'No due reminders'}>
                <IconButton
                  aria-label={dueCount ? `${dueCount} due reminders` : 'Reminders'}
                  onClick={() => navigate('/app/reminders')}
                  sx={{ width: 34, height: 34, border: '1px solid rgba(120,150,255,0.18)', borderRadius: '10px', bgcolor: 'rgba(10,22,48,0.6)' }}
                >
                  <Badge
                    badgeContent={dueCount}
                    max={99}
                    sx={{ '& .MuiBadge-badge': { backgroundImage: 'linear-gradient(135deg, #FF4D7A 0%, #FF7A59 100%)', color: '#fff', fontSize: 10, height: 16, minWidth: 16, px: 0.5, boxShadow: '0 0 0 2px #050B1A' } }}
                  >
                    <NotificationsNoneRoundedIcon sx={{ fontSize: 19 }} />
                  </Badge>
                </IconButton>
              </Tooltip>
            ) : null}
            <Button
              color="inherit"
              aria-haspopup="menu"
              aria-expanded={accountAnchor ? true : undefined}
              aria-controls={accountAnchor ? 'account-menu' : undefined}
              aria-label={t('navigation:accountMenu')}
              onClick={(event) => setAccountAnchor(event.currentTarget)}
              sx={{ color: 'text.primary', px: 1, minWidth: 0 }}
            >
              <Avatar sx={{ width: 32, height: 32, backgroundImage: 'linear-gradient(135deg, #168BFF 0%, #7652FF 100%)', color: '#fff', fontSize: '0.7rem', fontWeight: 650, boxShadow: '0 0 0 2px rgba(22,139,255,0.25)' }}>
                {initials(user?.full_name ?? '')}
              </Avatar>
              <Box sx={{ display: { xs: 'none', lg: 'block' }, textAlign: 'left', ml: 1.25, minWidth: 0 }}>
                <Typography noWrap variant="body2" sx={{ fontWeight: 500, maxWidth: 160, lineHeight: 1.3 }}>
                  {user?.full_name}
                </Typography>
                {leadRole ? (
                  <Box
                    component="span"
                    sx={{
                      display: 'block',
                      color: 'text.secondary',
                      fontSize: 11.5,
                      fontWeight: 500,
                      lineHeight: 1.3,
                      maxWidth: 160,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {roleLabel(leadRole, t)}
                  </Box>
                ) : null}
              </Box>
            </Button>
            <Menu
              id="account-menu"
              anchorEl={accountAnchor}
              open={Boolean(accountAnchor)}
              onClose={() => setAccountAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
              <MenuItem disabled sx={{ opacity: '1 !important', flexDirection: 'column', alignItems: 'flex-start' }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {user?.full_name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {user?.email}
                </Typography>
              </MenuItem>
              <MenuItem onClick={() => void onLogout()}>{t('auth:logout')}</MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>
        <Box
          id="main-content"
          component="main"
          sx={{ flex: 1, overflow: 'auto', px: { xs: 1.5, sm: 2.5, lg: 3 }, pt: { xs: 2, md: 2.5 }, pb: { xs: 11, md: 4 } }}
        >
          <Box sx={{ maxWidth: 1480, mx: 'auto' }}>
            {/* Re-keyed per route so every page fades in. */}
            <Box key={pathname} sx={{ animation: `inkRise .3s ${ease} both` }}>
              <Outlet />
            </Box>
          </Box>
        </Box>
      </Stack>
      {desktop ? null : <MobileTabBar onMore={() => setMobileOpen(true)} />}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <AiAssistant />
    </Box>
  )
}
