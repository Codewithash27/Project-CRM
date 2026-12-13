import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import type { SvgIconComponent } from '@mui/icons-material'
import { Box, ButtonBase, Menu, MenuItem, Stack, Typography, type SxProps, type Theme } from '@mui/material'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

import { NAV_ITEMS } from '../../layouts/AppLayout/nav'
import { mono } from '../../theme/theme'

/**
 * Shared building blocks for the "Midnight Aurora" design: page title, stat card, section card,
 * pill, view tabs and filter chips. Pages use these so every screen has the same look and spacing.
 */

/** Counts a plain number (e.g. "1,250") up from 0 when it appears or changes. */
export function CountUp({ value, duration = 700 }: { value: ReactNode; duration?: number }) {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value : null
  const target = text && /^[\d,]+$/.test(text) ? Number(text.replace(/,/g, '')) : null
  const [shown, setShown] = useState(target ?? 0)
  const from = useRef(0)
  useEffect(() => {
    if (target === null) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce || target === 0) {
      setShown(target)
      return
    }
    const start = performance.now()
    const begin = from.current
    let frame = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      setShown(Math.round(begin + (target - begin) * eased))
      if (p < 1) frame = requestAnimationFrame(tick)
      else from.current = target
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])
  if (target === null) return <>{value}</>
  return <>{text?.includes(',') ? shown.toLocaleString('en-IN') : shown}</>
}

export type Tone = 'default' | 'good' | 'attention' | 'warning' | 'dark'

/** Aurora accent colours for icon tiles and card glows. */
export type Accent = 'blue' | 'cyan' | 'violet' | 'mint' | 'amber' | 'rose'
export const ACCENTS: Record<Accent, { from: string; to: string; glow: string; text: string }> = {
  blue: { from: '#168BFF', to: '#3D6BFF', glow: 'rgba(22,139,255,0.35)', text: '#8CC6FF' },
  cyan: { from: '#16D9FF', to: '#168BFF', glow: 'rgba(22,217,255,0.30)', text: '#7EE8FF' },
  violet: { from: '#7652FF', to: '#A35BFF', glow: 'rgba(118,82,255,0.35)', text: '#B9A6FF' },
  mint: { from: '#10D6A0', to: '#16B8D9', glow: 'rgba(16,214,160,0.30)', text: '#7CEFCB' },
  amber: { from: '#F5A524', to: '#FF7A59', glow: 'rgba(245,165,36,0.30)', text: '#FCD34D' },
  rose: { from: '#FF4D7A', to: '#FF7A59', glow: 'rgba(255,77,122,0.32)', text: '#FDA4AF' },
}
const TONE_ACCENT: Record<Tone, Accent> = { default: 'blue', good: 'mint', attention: 'rose', warning: 'amber', dark: 'violet' }

const cardBorder = '1px solid rgba(120,150,255,0.12)'

/** Aurora glass surface used by every card: navy glass, soft blue hairline, a lit top edge. */
export const glassSx = {
  border: '1px solid rgba(120,150,255,0.14)',
  background: 'linear-gradient(180deg, rgba(18,34,70,0.72) 0%, rgba(11,22,46,0.72) 100%)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 20px 40px -24px rgba(0,4,20,0.9)',
  backdropFilter: 'blur(14px)',
} as const

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  children,
}: {
  title: ReactNode
  subtitle?: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', justifyContent: 'space-between', minWidth: 0 }}>
        <PageTitle eyebrow={eyebrow} title={title} subtitle={subtitle} />
        {actions ? (
          <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 }}>
            {actions}
          </Stack>
        ) : null}
      </Stack>
      {children}
    </Stack>
  )
}

export function IconTile({ icon: Icon, tone = 'default', size = 32, accent }: { icon: SvgIconComponent; tone?: Tone; size?: number; accent?: Accent }) {
  const a = ACCENTS[accent ?? TONE_ACCENT[tone]]
  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: size > 36 ? '12px' : '9px',
        backgroundImage: `linear-gradient(135deg, ${a.from} 0%, ${a.to} 100%)`,
        boxShadow: `0 8px 18px -10px ${a.from}`,
        color: '#fff',
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
      }}
    >
      <Icon sx={{ fontSize: size * 0.52 }} />
    </Box>
  )
}

/** One number with a label: gradient icon tile, big number, coloured hint and a soft accent glow. */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  accent,
  onClick,
  active,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  icon: SvgIconComponent
  tone?: Tone
  accent?: Accent
  onClick?: () => void
  active?: boolean
  featured?: boolean
}) {
  const a = ACCENTS[accent ?? TONE_ACCENT[tone]]
  const clickable = Boolean(onClick)
  return (
    <Box
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-pressed={clickable ? active : undefined}
      onClick={onClick}
      onKeyDown={(event) => {
        if (clickable && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onClick?.()
        }
      }}
      sx={{
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        px: 1.75,
        py: 1.4,
        borderRadius: '16px',
        ...glassSx,
        borderColor: active ? a.from : 'rgba(120,150,255,0.14)',
        cursor: clickable ? 'pointer' : 'default',
        minWidth: 0,
        height: '100%',
        boxSizing: 'border-box',
        transition: 'border-color .2s, transform .25s, box-shadow .25s',
        '&::after': {
          content: '""',
          position: 'absolute',
          right: -50,
          bottom: -60,
          width: 170,
          height: 140,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${a.glow} 0%, transparent 70%)`,
          pointerEvents: 'none',
        },
        '&:hover': {
          transform: 'translateY(-2px)',
          borderColor: a.from,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06), 0 18px 36px -20px ${a.glow}`,
        },
        ...(clickable && { '&:focus-visible': { outline: '2px solid #16D9FF', outlineOffset: 2 } }),
        '@media (prefers-reduced-motion: reduce)': { '&:hover': { transform: 'none' } },
      }}
    >
      <Box
        sx={{
          width: 40,
          height: 40,
          flexShrink: 0,
          borderRadius: '12px',
          display: 'grid',
          placeItems: 'center',
          color: '#fff',
          backgroundImage: `linear-gradient(135deg, ${a.from} 0%, ${a.to} 100%)`,
          boxShadow: `0 10px 22px -10px ${a.from}`,
        }}
      >
        <Icon sx={{ fontSize: 21 }} />
      </Box>
      <Box sx={{ minWidth: 0, position: 'relative', zIndex: 1 }}>
        <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 500, color: 'text.secondary' }}>
          {label}
        </Typography>
        <Typography
          sx={{
            fontSize: { xs: 22, sm: 24 },
            fontWeight: 700,
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
            color: tone === 'attention' ? '#FB7185' : '#F4F7FF',
          }}
        >
          <CountUp value={value} />
        </Typography>
        {hint ? (
          <Typography noWrap sx={{ fontSize: 11.5, fontWeight: 500, color: a.text, pr: clickable ? 2 : 0 }}>
            {hint}
          </Typography>
        ) : null}
      </Box>
      {clickable ? (
        <ArrowForwardRoundedIcon
          sx={{ position: 'absolute', right: 14, top: 14, fontSize: 16, color: a.text, opacity: 0.6, zIndex: 1 }}
        />
      ) : null}
    </Box>
  )
}

export function SectionCard({
  title,
  hint,
  action,
  children,
  fill,
  padded = true,
  sx,
}: {
  title?: ReactNode
  hint?: ReactNode
  action?: ReactNode
  children: ReactNode
  fill?: boolean
  padded?: boolean
  sx?: SxProps<Theme>
}) {
  return (
    <Box
      sx={[
        {
          borderRadius: '16px',
          ...glassSx,
          minWidth: 0,
          height: fill ? '100%' : undefined,
          boxSizing: 'border-box',
          overflow: 'hidden',
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {title ? (
        <Stack
          direction="row"
          spacing={1.5}
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            px: { xs: 1.5, sm: 2 },
            minHeight: 48,
            py: 1.25,
            borderBottom: cardBorder,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 600, fontSize: '0.875rem', letterSpacing: '-0.01em' }}>{title}</Typography>
            {hint ? <Typography sx={{ color: 'text.secondary', fontSize: 12 }}>{hint}</Typography> : null}
          </Box>
          {action}
        </Stack>
      ) : null}
      <Box sx={{ p: padded ? { xs: 1.5, sm: 2 } : 0 }}>{children}</Box>
    </Box>
  )
}

const PILL: Record<Tone, { bg: string; fg: string; dot: string }> = {
  default: { bg: 'rgba(120,150,255,0.06)', fg: '#C9D4EA', dot: 'rgba(255,255,255,0.3)' },
  good: { bg: 'rgba(16,185,129,0.14)', fg: '#34d399', dot: '#10b981' },
  attention: { bg: 'rgba(244,63,94,0.14)', fg: '#fb7185', dot: '#ef4444' },
  warning: { bg: 'rgba(245,158,11,0.14)', fg: '#fbbf24', dot: '#f59e0b' },
  dark: { bg: 'rgba(22,139,255,0.14)', fg: '#8CC6FF', dot: '#0F74E8' },
}

export function Pill({ label, tone = 'default', dot = false }: { label: ReactNode; tone?: Tone; dot?: boolean }) {
  const c = PILL[tone]
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.6,
        px: 0.75,
        height: 20,
        borderRadius: '5px',
        bgcolor: c.bg,
        color: c.fg,
        fontSize: 11.5,
        fontWeight: 500,
        whiteSpace: 'nowrap',
      }}
    >
      {dot ? <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: c.dot }} /> : null}
      {label}
    </Box>
  )
}

/** Big titles: plain white (name kept for older imports). */
export const gradientTitleSx = {
  color: '#F4F7FF',
} as const

/**
 * Page title in the Aurora style: glowing icon tile (the page's own nav icon unless one is passed),
 * a white title whose last word is lit blue → cyan, a count and a short description.
 */
export function PageTitle({
  title,
  subtitle,
  icon,
  count,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  icon?: SvgIconComponent
  count?: ReactNode
}) {
  const { pathname } = useLocation()
  const navIcon = NAV_ITEMS.find((item) => item.path !== '/app' && (pathname === item.path || pathname.startsWith(`${item.path}/`)))?.icon
  const Icon = icon ?? navIcon
  let heading: ReactNode = title
  if (typeof title === 'string' && title.trim().includes(' ')) {
    const words = title.trim().split(' ')
    const last = words.pop()
    heading = (
      <>
        {words.join(' ')}{' '}
        <Box component="span" sx={litWordSx}>
          {last}
        </Box>
      </>
    )
  }
  return (
    <Stack direction="row" spacing={1.75} sx={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
      {Icon ? (
        <Box
          aria-hidden
          sx={{
            width: { xs: 42, sm: 50 },
            height: { xs: 42, sm: 50 },
            flexShrink: 0,
            borderRadius: '15px',
            display: 'grid',
            placeItems: 'center',
            color: '#16D9FF',
            background: 'radial-gradient(circle at 30% 25%, rgba(22,217,255,0.30) 0%, rgba(22,139,255,0.12) 60%, rgba(118,82,255,0.10) 100%)',
            border: '1px solid rgba(22,217,255,0.35)',
            boxShadow: '0 0 24px -6px rgba(22,217,255,0.55), inset 0 1px 0 rgba(255,255,255,0.08)',
          }}
        >
          <Icon sx={{ fontSize: { xs: 22, sm: 26 } }} />
        </Box>
      ) : null}
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', minWidth: 0 }}>
          <Typography variant="h1" noWrap sx={{ fontSize: { xs: '1.35rem', sm: '1.75rem' }, fontWeight: 700, letterSpacing: '-0.03em', color: '#F4F7FF' }}>
            {heading}
          </Typography>
          {count !== undefined && count !== null ? (
            <Typography sx={{ color: 'text.secondary', fontSize: 14, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{count}</Typography>
          ) : null}
        </Stack>
        {subtitle ? (
          <Typography noWrap sx={{ color: 'text.secondary', fontSize: 13, maxWidth: '72ch', display: { xs: 'none', sm: 'block' } }}>
            {subtitle}
          </Typography>
        ) : null}
      </Box>
    </Stack>
  )
}

/** Blue → cyan lit text for one highlighted word in a title. */
export const litWordSx = {
  backgroundImage: 'linear-gradient(90deg, #4DA6FF 0%, #16D9FF 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
} as const

export function TonePill({ label, bg, color }: { label: string; bg?: string; color?: string }) {
  const fg = color ?? '#4A5B80'
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.6,
        px: 0.75,
        height: 20,
        borderRadius: '5px',
        bgcolor: bg ?? 'rgba(120,150,255,0.06)',
        color: fg,
        fontSize: 11.5,
        fontWeight: 500,
        whiteSpace: 'nowrap',
      }}
    >
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: fg }} />
      {label || '—'}
    </Box>
  )
}

/** Record code (HIRING-0037) in mono so codes line up and scan like IDs. */
export function MonoId({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return (
    <Box
      component="span"
      sx={[
        { fontFamily: mono, fontSize: 11.5, color: 'text.secondary', letterSpacing: '-0.01em', whiteSpace: 'nowrap' },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {children}
    </Box>
  )
}

const AVATAR_TINTS: [string, string][] = [
  ['rgba(22,139,255,0.2)', '#8CC6FF'],
  ['rgba(56,189,248,0.18)', '#7dd3fc'],
  ['rgba(16,185,129,0.18)', '#6ee7b7'],
  ['rgba(249,115,22,0.18)', '#fdba74'],
  ['rgba(236,72,153,0.18)', '#f9a8d4'],
  ['rgba(120,150,255,0.08)', '#DCE4F5'],
  ['rgba(20,184,166,0.18)', '#5eead4'],
  ['rgba(234,179,8,0.18)', '#fde047'],
]

/** Initials avatar with a stable soft colour per name. */
export function NameAvatar({ name, size = 28 }: { name: string; size?: number }) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const initials = parts.length === 0 ? '?' : parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[parts.length - 1][0]}`
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const [bg, fg] = AVATAR_TINTS[hash % AVATAR_TINTS.length]
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        borderRadius: '50%',
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        bgcolor: bg,
        color: fg,
        boxShadow: `inset 0 0 0 1px ${fg}33`,
        fontSize: size * 0.37,
        fontWeight: 600,
        textTransform: 'uppercase',
      }}
    >
      {initials}
    </Box>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** Greeting row at the top of overview pages: date, greeting, one-line summary, actions. */
export function HeroBanner({
  name,
  summary,
  actions,
  eyebrow,
}: {
  name?: string
  summary?: ReactNode
  actions?: ReactNode
  eyebrow?: ReactNode
}) {
  const first = name?.trim().split(/\s+/)[0]
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: '20px',
        p: { xs: 2.25, sm: 3 },
        ...glassSx,
        background: [
          'radial-gradient(60% 140% at 100% 0%, rgba(118,82,255,0.28) 0%, transparent 60%)',
          'radial-gradient(50% 120% at 0% 100%, rgba(22,139,255,0.26) 0%, transparent 60%)',
          'linear-gradient(180deg, rgba(18,34,70,0.8) 0%, rgba(11,22,46,0.8) 100%)',
        ].join(', '),
      }}
    >
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        sx={{ position: 'relative', alignItems: { md: 'flex-end' }, justifyContent: 'space-between' }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#34d399', boxShadow: '0 0 10px #34d399' }} />
            <Typography sx={{ fontSize: 12, color: 'text.secondary', letterSpacing: '0.04em' }}>{eyebrow ?? date}</Typography>
          </Stack>
          <Typography sx={{ ...gradientTitleSx, fontSize: { xs: 26, sm: 34 }, fontWeight: 650, letterSpacing: '-0.035em', mt: 0.75, lineHeight: 1.1 }}>
            {greeting()}
            {first ? (
              <>
                ,{' '}
                <Box component="span" sx={litWordSx}>
                  {first}
                </Box>
              </>
            ) : null}
          </Typography>
          {summary ? <Typography sx={{ color: 'text.secondary', mt: 0.75, fontSize: 14, maxWidth: '60ch' }}>{summary}</Typography> : null}
        </Box>
        {actions ? (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', flexShrink: 0 }}>
            {actions}
          </Stack>
        ) : null}
      </Stack>
    </Box>
  )
}

export type ViewOption<V extends string> = { value: V; label: ReactNode; count?: number; tone?: 'attention' }

/** Saved-view tabs under a page title (All / Due today / Overdue …). Underline marks the open one. */
export function ViewTabs<V extends string>({
  value,
  onChange,
  options,
  label,
  end,
}: {
  value: V
  onChange: (value: V) => void
  options: ViewOption<V>[]
  label: string
  end?: ReactNode
}) {
  return (
    <Stack
      direction="row"
      sx={{ alignItems: 'center', borderBottom: cardBorder, minWidth: 0, gap: 1 }}
    >
      <Stack
        role="tablist"
        aria-label={label}
        direction="row"
        sx={{ gap: { xs: 1.75, sm: 2.25 }, overflowX: 'auto', flex: 1, minWidth: 0, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}
      >
        {options.map((option) => {
          const active = option.value === value
          return (
            <ButtonBase
              key={option.value}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(option.value)}
              sx={{
                position: 'relative',
                gap: 0.75,
                height: 38,
                flexShrink: 0,
                fontFamily: 'inherit',
                fontSize: 13,
                fontWeight: 500,
                color: active ? 'text.primary' : 'text.secondary',
                transition: 'color .12s',
                '&:hover': { color: 'text.primary' },
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: -1,
                  height: 2,
                  borderRadius: 2,
                  backgroundImage: active ? 'linear-gradient(90deg, #168BFF 0%, #16D9FF 100%)' : 'none',
                  boxShadow: active ? '0 0 10px rgba(22,217,255,0.55)' : 'none',
                  transition: 'all .2s',
                },
                '&:focus-visible': { outline: '2px solid #0F74E8', outlineOffset: 2 },
              }}
            >
              {option.label}
              {option.count !== undefined ? (
                <Box
                  component="span"
                  sx={{
                    fontSize: 11.5,
                    fontVariantNumeric: 'tabular-nums',
                    color: option.tone === 'attention' && option.count > 0 ? '#fb7185' : active ? '#8CC6FF' : '#64779C',
                    px: 0.6,
                    py: '1px',
                    borderRadius: '6px',
                    bgcolor: option.tone === 'attention' && option.count > 0 ? 'rgba(244,63,94,0.14)' : active ? 'rgba(22,139,255,0.18)' : 'rgba(120,150,255,0.05)',
                  }}
                >
                  {option.count}
                </Box>
              ) : null}
            </ButtonBase>
          )
        })}
      </Stack>
      {end ? <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0, pb: 0.5 }}>{end}</Stack> : null}
    </Stack>
  )
}

export type ChipOption = { value: string; label: ReactNode }

/**
 * Compact filter: dashed chip "Status ▾" when empty; filled "Status: Hot ×" when set.
 * Opens a menu of options. `emptyValue` is the value meaning "no filter" (default '').
 */
export function FilterChip({
  label,
  value,
  options,
  onChange,
  emptyValue = '',
  clearable = true,
  icon: Icon,
}: {
  label: string
  value: string
  options: ChipOption[]
  onChange: (value: string) => void
  emptyValue?: string
  clearable?: boolean
  icon?: SvgIconComponent
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const set = value !== emptyValue && value !== ''
  const current = options.find((option) => option.value === value)
  return (
    <>
      <ButtonBase
        aria-haspopup="menu"
        aria-label={`${label}${set && current ? `: ${typeof current.label === 'string' ? current.label : value}` : ''}`}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{
          height: 34,
          pl: 1.25,
          pr: set && clearable ? 0.5 : 1,
          gap: 0.6,
          borderRadius: '10px',
          fontFamily: 'inherit',
          fontSize: 13,
          fontWeight: 500,
          whiteSpace: 'nowrap',
          flexShrink: 0,
          border: set ? '1px solid rgba(22,139,255,0.40)' : '1px solid rgba(120,150,255,0.18)',
          bgcolor: set ? 'rgba(22,139,255,0.14)' : 'rgba(6,14,32,0.6)',
          color: set ? '#8CC6FF' : 'text.secondary',
          transition: 'border-color .12s, background-color .12s, color .12s',
          '&:hover': { borderColor: set ? '#8CC6FF' : 'rgba(22,139,255,0.45)', color: set ? '#8CC6FF' : 'text.primary' },
          '&:focus-visible': { outline: '2px solid #0F74E8', outlineOffset: 2 },
        }}
      >
        {Icon ? <Icon sx={{ fontSize: 16 }} /> : null}
        {set ? (
          <>
            <Box component="span" sx={{ color: '#4DA6FF' }}>
              {label}:
            </Box>
            <Box component="span" sx={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {current?.label ?? value}
            </Box>
          </>
        ) : (
          label
        )}
        {set && clearable ? (
          <Box
            component="span"
            role="button"
            aria-label={`Clear ${label}`}
            onClick={(event) => {
              event.stopPropagation()
              onChange(emptyValue)
            }}
            sx={{ display: 'grid', placeItems: 'center', width: 20, height: 20, borderRadius: '4px', '&:hover': { bgcolor: 'rgba(22,139,255,0.22)' } }}
          >
            <CloseRoundedIcon sx={{ fontSize: 14 }} />
          </Box>
        ) : (
          <KeyboardArrowDownRoundedIcon sx={{ fontSize: 16 }} />
        )}
      </ButtonBase>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { minWidth: 180, maxHeight: 360 } } }}>
        {options.map((option) => (
          <MenuItem
            key={option.value}
            selected={option.value === value}
            onClick={() => {
              onChange(option.value)
              setAnchor(null)
            }}
          >
            {option.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
