import AddRoundedIcon from '@mui/icons-material/AddRounded'
import type { SvgIconComponent } from '@mui/icons-material'
import {
  Avatar,
  Box,
  ButtonBase,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import MenuOpenOutlinedIcon from '@mui/icons-material/MenuOpenOutlined'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import MenuOutlinedIcon from '@mui/icons-material/MenuOutlined'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink, useLocation } from 'react-router-dom'

import { roleLabel } from '../../access/role-label'
import { useAuth } from '../../store/auth-context'
import { useReminderCount } from './useReminderCount'
import { SECTIONS, homePathForRoles, isNavActive, primaryRole, visibleNav, type NavItem } from './nav'

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'A'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

/** White tile with the board mark — same mark as the sign-in page. */
export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        borderRadius: '7px',
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        backgroundImage: 'linear-gradient(135deg, #168BFF 0%, #7652FF 100%)',
        boxShadow: '0 6px 18px -8px rgba(22,139,255,0.9)',
      }}
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 20 20" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2.5" y="2.5" width="6" height="8" rx="1.5" />
        <rect x="11.5" y="2.5" width="6" height="5" rx="1.5" />
        <rect x="11.5" y="10.5" width="6" height="7" rx="1.5" />
        <rect x="2.5" y="13.5" width="6" height="4" rx="1.5" />
      </svg>
    </Box>
  )
}

function NavButton({
  item,
  label,
  collapsed,
  active,
  badge,
  onNavigate,
}: {
  item: NavItem
  label: string
  collapsed: boolean
  active: boolean
  badge?: number
  onNavigate?: () => void
}) {
  const Icon = item.icon
  const tip = badge && badge > 0 ? `${label} (${badge})` : label
  const button = (
    <ListItemButton
      component={RouterLink}
      to={item.path}
      selected={active}
      aria-current={active ? 'page' : undefined}
      aria-label={tip}
      onClick={onNavigate}
      sx={{
        position: 'relative',
        minHeight: 36,
        borderRadius: '9px',
        mb: '2px',
        px: 1,
        justifyContent: collapsed ? 'center' : 'flex-start',
        color: active ? '#F4F7FF' : '#91A3C5',
        transition: 'background-color .2s, color .2s, box-shadow .2s',
        '&.Mui-selected': {
          background: 'linear-gradient(90deg, rgba(22,139,255,0.26) 0%, rgba(118,82,255,0.10) 100%)',
          color: '#F4F7FF',
          boxShadow: 'inset 0 0 0 1px rgba(22,139,255,0.30), 0 6px 20px -12px rgba(22,139,255,0.8)',
          '& .MuiListItemIcon-root': { color: '#16D9FF' },
        },
        '&.Mui-selected::before': {
          content: '""',
          position: 'absolute',
          left: -8,
          top: 7,
          bottom: 7,
          width: 3,
          borderRadius: '0 3px 3px 0',
          backgroundImage: 'linear-gradient(180deg, #16D9FF 0%, #168BFF 100%)',
          boxShadow: '0 0 10px rgba(22,217,255,0.6)',
        },
        '&.Mui-selected:hover': { background: 'linear-gradient(90deg, rgba(22,139,255,0.32) 0%, rgba(118,82,255,0.14) 100%)' },
        '&:hover': { bgcolor: 'rgba(120,150,255,0.05)', color: '#F4F7FF' },
        '&:focus-visible': { outline: '2px solid #4DA6FF', outlineOffset: '-2px' },
      }}
    >
      <ListItemIcon
        sx={{
          minWidth: collapsed ? 0 : 28,
          color: 'inherit',
          justifyContent: 'center',
          position: 'relative',
        }}
      >
        <Icon sx={{ fontSize: 18 }} aria-hidden />
        {collapsed && badge && badge > 0 ? (
          <Box
            sx={{
              position: 'absolute',
              top: -2,
              right: -2,
              minWidth: 16,
              height: 16,
              px: 0.4,
              borderRadius: 999,
              bgcolor: '#168BFF',
              color: '#ffffff',
              fontSize: 10,
              fontWeight: 700,
              display: 'grid',
              placeItems: 'center',
              lineHeight: 1,
            }}
          >
            {badge > 99 ? '99+' : badge}
          </Box>
        ) : null}
      </ListItemIcon>
      {collapsed ? null : (
        <ListItemText
          primary={
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Box component="span" sx={{ fontWeight: 500, fontSize: '0.8125rem', letterSpacing: '-0.005em' }}>
                {label}
              </Box>
              {badge && badge > 0 ? (
                <Box
                  component="span"
                  sx={{
                    minWidth: 20,
                    height: 18,
                    px: 0.6,
                    borderRadius: '5px',
                    backgroundImage: 'linear-gradient(135deg, #168BFF 0%, #7652FF 100%)',
                    color: '#ffffff',
                    fontSize: 11,
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {badge > 99 ? '99+' : badge}
                </Box>
              ) : null}
            </Stack>
          }
        />
      )}
    </ListItemButton>
  )

  if (!collapsed) return button
  return (
    <Tooltip title={tip} placement="right">
      {button}
    </Tooltip>
  )
}

/** A quiet row in the sidebar for an action (New lead, Ask CRM). */
function QuickRow({
  collapsed,
  icon: Icon,
  label,
  hint,
  to,
  onClick,
}: {
  collapsed: boolean
  icon: SvgIconComponent
  label: string
  hint?: string
  to?: string
  onClick?: () => void
}) {
  const linkProps = to ? { component: RouterLink, to } : {}
  const row = (
    <ButtonBase
      {...linkProps}
      onClick={onClick}
      aria-label={label}
      sx={{
        width: '100%',
        height: 32,
        px: 1,
        gap: 1,
        borderRadius: '6px',
        justifyContent: collapsed ? 'center' : 'flex-start',
        color: '#C9D4EA',
        fontFamily: 'inherit',
        fontSize: '0.8125rem',
        fontWeight: 500,
        border: '1px solid rgba(120,150,255,0.14)',
        transition: 'background-color .12s, border-color .12s',
        '&:hover': { bgcolor: 'rgba(120,150,255,0.05)', borderColor: 'rgba(255,255,255,0.14)', color: '#F4F7FF' },
        '&:focus-visible': { outline: '2px solid #4DA6FF', outlineOffset: 2 },
      }}
    >
      <Icon sx={{ fontSize: 17, color: '#91A3C5' }} />
      {collapsed ? null : (
        <>
          <Box component="span" sx={{ flex: 1, textAlign: 'left' }}>
            {label}
          </Box>
          {hint ? (
            <Box component="span" sx={{ fontSize: 10.5, color: '#64779C' }}>
              {hint}
            </Box>
          ) : null}
        </>
      )}
    </ButtonBase>
  )
  return collapsed ? (
    <Tooltip title={label} placement="right">
      {row}
    </Tooltip>
  ) : (
    row
  )
}

export function SidebarNav({
  collapsed,
  showCollapse,
  onToggleCollapse,
  onNavigate,
  onLogout,
}: {
  collapsed: boolean
  showCollapse: boolean
  onToggleCollapse?: () => void
  onNavigate?: () => void
  onLogout?: () => void
}) {
  const { t } = useTranslation(['navigation', 'access', 'auth'])
  const { user } = useAuth()
  const { pathname } = useLocation()
  const roles = user?.roles ?? []
  const items = visibleNav(roles, user?.permissions ?? [])
  const roleNames = user?.roles.map((role) => roleLabel(role, t)).join(', ')
  const leadRole = primaryRole(roles)
  const homePath = homePathForRoles(roles)
  const showReminders = items.some((item) => item.id === 'reminders')
  const reminderCount = useReminderCount(showReminders)
  const canCreateLead = Boolean(user?.permissions.includes('leads.create')) && items.some((item) => item.id === 'leads')


  return (
    <Stack sx={{ height: '100%' }}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.25}
        sx={{ px: collapsed ? 1 : 1.75, minHeight: 52, justifyContent: collapsed ? 'center' : 'flex-start' }}
      >
        {collapsed && showCollapse ? null : <BrandMark />}
        {collapsed ? null : (
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              component={RouterLink}
              to={homePath}
              onClick={onNavigate}
              sx={{
                display: 'block',
                color: '#ffffff',
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: '0.875rem',
                letterSpacing: '-0.01em',
                lineHeight: 1.2,
              }}
            >
              {t('navigation:brand')} {t('navigation:product')}
            </Typography>
          </Box>
        )}
        {showCollapse ? (
          <Tooltip title={collapsed ? t('navigation:expandSidebar') : t('navigation:collapseSidebar')} placement="right">
            <IconButton
              size="small"
              aria-label={collapsed ? t('navigation:expandSidebar') : t('navigation:collapseSidebar')}
              onClick={onToggleCollapse}
              sx={{ color: '#64779C', '&:hover': { color: '#ffffff', bgcolor: 'rgba(120,150,255,0.06)' } }}
            >
              {collapsed ? <MenuOutlinedIcon fontSize="small" /> : <MenuOpenOutlinedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        ) : null}
      </Stack>

      {canCreateLead ? (
        <Box sx={{ px: 1, pb: 1 }}>
          <QuickRow
            collapsed={collapsed}
            icon={AddRoundedIcon}
            label="New lead"
            to="/app/leads?new=1"
            onClick={onNavigate}
          />
        </Box>
      ) : null}

      <Box component="nav" aria-label={t('navigation:mainNavigation')} sx={{ flex: 1, overflowY: 'auto', px: 1, pb: 2, '&::-webkit-scrollbar-thumb': { backgroundColor: '#2A3B63' } }}>
        {SECTIONS.map((section) => {
          const sectionItems = items.filter((item) => item.section === section)
          if (sectionItems.length === 0) return null
          const showHeading = items.some((item) => item.section !== section)
          return (
            <Box key={section} sx={{ mb: 1 }}>
              {collapsed || !showHeading ? null : (
                <Typography
                  variant="caption"
                  sx={{
                    display: 'block',
                    px: 1,
                    pt: 1.25,
                    pb: 0.5,
                    color: '#64779C',
                    fontSize: 11.5,
                    fontWeight: 500,
                  }}
                >
                  {t(`navigation:sections.${section}`)}
                </Typography>
              )}
              <List disablePadding>
                {sectionItems.map((item) => (
                  <NavButton
                    key={item.id}
                    item={item}
                    label={t(`navigation:items.${item.id}`)}
                    collapsed={collapsed}
                    active={isNavActive(pathname, item)}
                    badge={item.id === 'reminders' ? reminderCount : undefined}
                    onNavigate={onNavigate}
                  />
                ))}
              </List>
            </Box>
          )
        })}
      </Box>


      <Box sx={{ p: 1, borderTop: '1px solid rgba(120,150,255,0.06)' }}>
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ p: 0.75, borderRadius: '6px', justifyContent: collapsed ? 'center' : 'flex-start' }}
        >
          <Avatar
            sx={{
              width: 26,
              height: 26,
              bgcolor: '#2A3B63',
              color: '#F4F7FF',
              fontSize: '0.6875rem',
              fontWeight: 600,
            }}
          >
            {initials(user?.full_name ?? '')}
          </Avatar>
          {collapsed ? null : (
            <>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography noWrap sx={{ fontWeight: 500, fontSize: '0.8125rem', color: '#F4F7FF', lineHeight: 1.3 }}>
                  {user?.full_name}
                </Typography>
                <Typography noWrap sx={{ fontSize: 11.5, color: '#64779C', lineHeight: 1.3 }}>
                  {leadRole ? roleLabel(leadRole, t) : roleNames}
                </Typography>
              </Box>
              {onLogout ? (
                <Tooltip title={t('auth:logout')} placement="top">
                  <IconButton
                    size="small"
                    aria-label={t('auth:logout')}
                    onClick={onLogout}
                    sx={{ color: '#64779C', '&:hover': { color: '#ffffff', bgcolor: 'rgba(120,150,255,0.06)' } }}
                  >
                    <LogoutRoundedIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              ) : null}
            </>
          )}
        </Stack>
      </Box>
    </Stack>
  )
}
