import { alpha, createTheme } from '@mui/material/styles'

/**
 * Aadi CRM — "Midnight Aurora" theme.
 * Deep navy canvas, glass cards, a blue → violet aurora for primary actions and the active item,
 * cyan for focus, and clear status colours: green = good, amber = due soon, rose = problem.
 * Glow is kept low so it reads as enterprise software, not a game.
 */
export const ink = {
  950: '#09090b',
  900: '#18181b',
  800: '#27272a',
  700: '#3f3f46',
  600: '#52525b',
  500: '#71717a',
  400: '#a1a1aa',
  300: '#d4d4d8',
  200: '#e4e4e7',
  100: '#f4f4f5',
  50: '#fafafa',
} as const

/** Brand accent — electric blue, with cyan and violet partners. */
export const accent = {
  700: '#0B5FD1',
  600: '#0F74E8',
  500: '#168BFF',
  400: '#4DA6FF',
  300: '#8CC6FF',
  100: 'rgba(22,139,255,0.24)',
  50: 'rgba(22,139,255,0.14)',
} as const

export const cyan = '#16D9FF'
export const violet = '#7652FF'
export const mint = '#10D6A0'

/** Surfaces and lines of the dark UI. */
export const night = {
  canvas: '#050B1A',
  sidebar: '#071426',
  surface: '#0C1730',
  raised: '#0F1C3A',
  popover: '#111F40',
  line: 'rgba(120,150,255,0.13)',
  lineSoft: 'rgba(120,150,255,0.08)',
  lineStrong: 'rgba(120,160,255,0.24)',
  hover: 'rgba(120,150,255,0.06)',
  text: '#F4F7FF',
  muted: '#91A3C5',
  faint: '#64779C',
} as const

/** Signature aurora gradient for primary actions and the active item. */
export const glow = 'linear-gradient(135deg, #168BFF 0%, #7652FF 100%)'
export const glowSoft = 'linear-gradient(90deg, rgba(22,139,255,0.22) 0%, rgba(118,82,255,0.10) 100%)'
/** Soft coloured shadow used under primary actions (kept subtle). */
export const glowShadow = '0 8px 22px -10px rgba(22,139,255,0.75)'
/** Glass card fill. */
export const glass = 'linear-gradient(180deg, rgba(20,36,72,0.72) 0%, rgba(12,23,48,0.72) 100%)'

export const mono = '"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace'
export const border = night.line

const sans = '"Inter", "Noto Sans Devanagari", system-ui, -apple-system, "Segoe UI", sans-serif'

const focusRing = {
  '&:focus-visible': {
    outline: `2px solid ${cyan}`,
    outlineOffset: '2px',
  },
}

const popShadow = '0 24px 48px -12px rgba(0,4,20,0.8), 0 0 0 1px rgba(120,150,255,0.10)'

/** Motion: one easing curve and a few keyframes shared by every screen. */
export const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'

const staggerDelays = Object.fromEntries(
  Array.from({ length: 16 }, (_, i) => [`&:nth-of-type(${i + 1})`, { animationDelay: `${i * 40}ms` }]),
)

const motion = {
  '@keyframes inkRise': {
    from: { opacity: 0, transform: 'translateY(8px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@keyframes inkFade': { from: { opacity: 0 }, to: { opacity: 1 } },
  '@keyframes inkPop': {
    from: { opacity: 0, transform: 'scale(0.97) translateY(6px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@keyframes inkSlideIn': {
    from: { opacity: 0, transform: 'translateX(-8px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@keyframes inkShimmer': {
    '0%': { backgroundPosition: '-400px 0' },
    '100%': { backgroundPosition: '400px 0' },
  },
  '@keyframes inkGlow': {
    '0%, 100%': { boxShadow: '0 0 0 0 rgba(22,217,255,0.45)' },
    '50%': { boxShadow: '0 0 0 6px rgba(22,217,255,0)' },
  },
  '@keyframes robotFloat': {
    '0%, 100%': { transform: 'translateY(0)' },
    '50%': { transform: 'translateY(-4px)' },
  },
  '@keyframes robotBlink': {
    '0%, 92%, 100%': { transform: 'scaleY(1)' },
    '95%': { transform: 'scaleY(0.1)' },
  },
  '@keyframes auroraDrift': {
    '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
    '50%': { transform: 'translate3d(-3%,2%,0) scale(1.06)' },
  },
  '.ink-stagger > *': { animation: `inkRise .45s ${ease} both`, ...staggerDelays },
  '@media (prefers-reduced-motion: reduce)': {
    '*, *::before, *::after': {
      animationDuration: '0.01ms !important',
      animationIterationCount: '1 !important',
      transitionDuration: '0.01ms !important',
    },
  },
}

const inputBg = 'rgba(10,22,48,0.7)'

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: accent[500], dark: accent[700], light: accent[300], contrastText: '#ffffff' },
    secondary: { main: violet, dark: '#5B3AE6', light: '#A28BFF', contrastText: '#ffffff' },
    background: { default: night.canvas, paper: night.surface },
    text: { primary: night.text, secondary: night.muted, disabled: '#4A5B80' },
    divider: night.line,
    grey: { ...ink, A100: ink[100], A200: ink[200], A400: ink[400], A700: ink[700] },
    action: {
      hover: night.hover,
      selected: 'rgba(22,139,255,0.14)',
      focus: 'rgba(22,139,255,0.18)',
      disabled: '#4A5B80',
      disabledBackground: 'rgba(120,150,255,0.08)',
    },
    error: { main: '#fb7185', dark: '#e11d48', light: 'rgba(244,63,94,0.14)', contrastText: '#ffffff' },
    success: { main: mint, dark: '#0AA57B', light: 'rgba(16,214,160,0.14)', contrastText: '#03251B' },
    warning: { main: '#fbbf24', dark: '#d97706', light: 'rgba(245,158,11,0.14)', contrastText: '#1f1300' },
    info: { main: cyan, dark: '#0BA9CC', light: 'rgba(22,217,255,0.14)', contrastText: '#03202A' },
  },
  typography: {
    fontFamily: sans,
    h1: { fontFamily: sans, fontSize: '1.5rem', fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1.2 },
    h2: { fontFamily: sans, fontSize: '1.25rem', fontWeight: 650, letterSpacing: '-0.02em' },
    h3: { fontFamily: sans, fontSize: '1.125rem', fontWeight: 650, letterSpacing: '-0.015em' },
    h4: { fontFamily: sans, fontWeight: 650, letterSpacing: '-0.02em' },
    h5: { fontFamily: sans, fontWeight: 650, letterSpacing: '-0.015em' },
    h6: { fontFamily: sans, fontWeight: 600, letterSpacing: '-0.01em' },
    subtitle1: { fontWeight: 600, letterSpacing: '-0.005em' },
    subtitle2: { fontWeight: 600 },
    body1: { fontSize: '0.875rem', lineHeight: 1.5 },
    body2: { fontSize: '0.8125rem', lineHeight: 1.5 },
    caption: { fontSize: '0.75rem', color: night.muted },
    overline: { fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.1em', lineHeight: 1.6 },
    button: { fontFamily: sans, fontWeight: 550, fontSize: '0.8125rem', letterSpacing: '-0.005em' },
  },
  shape: { borderRadius: 10 },
  shadows: ['none', ...Array(24).fill(popShadow)] as unknown as ReturnType<typeof createTheme>['shadows'],
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        ...motion,
        html: { WebkitFontSmoothing: 'antialiased', MozOsxFontSmoothing: 'grayscale', colorScheme: 'dark' },
        body: {
          margin: 0,
          backgroundColor: night.canvas,
          color: night.text,
          fontFamily: sans,
          fontFeatureSettings: '"cv11", "ss01"',
        },
        '::selection': { backgroundColor: 'rgba(22,139,255,0.45)', color: '#ffffff' },
        'input[type="date"], input[type="datetime-local"]': { colorScheme: 'dark' },
        '*::-webkit-scrollbar': { width: 10, height: 10 },
        '*::-webkit-scrollbar-thumb': {
          backgroundColor: 'rgba(120,150,255,0.18)',
          borderRadius: 999,
          border: '2px solid transparent',
          backgroundClip: 'content-box',
        },
        '*::-webkit-scrollbar-thumb:hover': { backgroundColor: 'rgba(120,150,255,0.3)' },
        '*::-webkit-scrollbar-track': { background: 'transparent' },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          textTransform: 'none',
          minHeight: 34,
          borderRadius: 9,
          paddingInline: 14,
          transition: 'background-color .15s, border-color .15s, color .15s, box-shadow .2s, transform .12s',
          '&:active': { transform: 'scale(0.97)' },
          ...focusRing,
        },
        sizeSmall: { minHeight: 28, paddingInline: 10, fontSize: '0.78rem' },
        sizeLarge: { minHeight: 44, paddingInline: 18, fontSize: '0.875rem' },
        contained: { boxShadow: 'none', '&:hover': { boxShadow: 'none' } },
        containedPrimary: {
          color: '#ffffff',
          backgroundImage: glow,
          boxShadow: glowShadow,
          '&:hover': { backgroundImage: glow, boxShadow: '0 10px 26px -10px rgba(22,139,255,0.95)', filter: 'brightness(1.08)' },
          '&.Mui-disabled': { backgroundImage: 'none', boxShadow: 'none' },
        },
        outlined: {
          borderColor: night.line,
          color: night.text,
          backgroundColor: inputBg,
          '&:hover': { borderColor: night.lineStrong, backgroundColor: 'rgba(22,139,255,0.08)' },
        },
        text: { color: '#C9D4EA', '&:hover': { backgroundColor: night.hover } },
        textError: { color: '#fb7185', '&:hover': { backgroundColor: 'rgba(244,63,94,0.1)' } },
        outlinedError: { color: '#fb7185', borderColor: 'rgba(244,63,94,0.35)', '&:hover': { borderColor: '#fb7185', backgroundColor: 'rgba(244,63,94,0.1)' } },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          color: night.muted,
          transition: 'background-color .15s, color .15s, transform .12s',
          '&:hover': { backgroundColor: 'rgba(120,150,255,0.10)', color: night.text },
          '&:active': { transform: 'scale(0.92)' },
          ...focusRing,
        },
      },
    },
    MuiFab: { styleOverrides: { root: { boxShadow: popShadow, ...focusRing } } },
    MuiLink: {
      defaultProps: { underline: 'hover' },
      styleOverrides: { root: { fontWeight: 550, color: accent[300], ...focusRing } },
    },
    MuiListItemButton: { styleOverrides: { root: focusRing } },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: 'none', backgroundColor: night.surface },
        rounded: { borderRadius: 14 },
        outlined: { borderColor: night.line },
      },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: 14, borderColor: night.line, backgroundColor: night.surface } },
    },
    MuiCardHeader: {
      styleOverrides: { title: { fontWeight: 600, fontSize: '0.9375rem', letterSpacing: '-0.01em' } },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          backgroundColor: night.raised,
          border: `1px solid ${night.line}`,
          boxShadow: '0 40px 80px -20px rgba(0,4,20,0.9), 0 0 0 1px rgba(120,150,255,0.08)',
          animation: `inkPop .25s ${ease} both`,
        },
      },
    },
    MuiBackdrop: {
      styleOverrides: { root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(2,6,18,0.65)', backdropFilter: 'blur(4px)' } } },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontWeight: 650, fontSize: '1.0625rem', letterSpacing: '-0.015em' } },
    },
    MuiDrawer: {
      styleOverrides: { paper: { borderColor: night.line, backgroundColor: night.surface } },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 7, fontWeight: 500, fontSize: 12, height: 24 },
        sizeSmall: { height: 22, fontSize: 11.5 },
        filled: { backgroundColor: 'rgba(120,150,255,0.10)', color: '#DCE4F5' },
        outlined: { borderColor: night.line, color: '#C9D4EA' },
        colorPrimary: { '&.MuiChip-filled': { backgroundColor: accent[50], color: accent[300] } },
        colorSuccess: { '&.MuiChip-filled': { backgroundColor: 'rgba(16,214,160,0.14)', color: mint } },
        colorError: { '&.MuiChip-filled': { backgroundColor: 'rgba(244,63,94,0.14)', color: '#fb7185' } },
        colorWarning: { '&.MuiChip-filled': { backgroundColor: 'rgba(245,158,11,0.14)', color: '#fbbf24' } },
        colorInfo: { '&.MuiChip-filled': { backgroundColor: accent[50], color: accent[300] } },
      },
    },
    MuiTextField: { defaultProps: { size: 'small', variant: 'outlined' } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 9,
          backgroundColor: inputBg,
          minHeight: 38,
          alignItems: 'center',
          transition: 'box-shadow .15s, background-color .15s',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: night.line },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: night.lineStrong },
          '&.Mui-focused': { backgroundColor: 'rgba(12,26,56,0.9)', boxShadow: `0 0 0 3px ${alpha(accent[500], 0.22)}` },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: accent[400], borderWidth: 1 },
          '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: '#fb7185' },
          '&.Mui-disabled': { backgroundColor: 'rgba(120,150,255,0.03)' },
          '&.Mui-disabled .MuiOutlinedInput-notchedOutline': { borderColor: night.lineSoft },
        },
        input: {
          padding: '9px 12px',
          lineHeight: 1.5,
          boxSizing: 'border-box',
          '&::placeholder': { color: night.faint, opacity: 1 },
        },
        inputSizeSmall: { padding: '8px 12px', fontSize: '0.8125rem' },
      },
    },
    MuiInputBase: {
      styleOverrides: { input: { '&::placeholder': { color: night.faint, opacity: 1 } } },
    },
    MuiSelect: {
      styleOverrides: { select: { display: 'flex', alignItems: 'center', minHeight: '1.4375em' } },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: { lineHeight: 1.4, color: night.muted, '&.Mui-focused': { color: accent[300] } },
        outlined: { '&.MuiInputLabel-shrink': { transform: 'translate(14px, -9px) scale(0.78)' } },
        asterisk: { color: '#fb7185' },
      },
    },
    MuiFormLabel: { styleOverrides: { asterisk: { color: '#fb7185' } } },
    MuiFormHelperText: { styleOverrides: { root: { marginLeft: 2, fontSize: '0.75rem', color: night.faint } } },
    MuiFormControlLabel: {
      styleOverrides: {
        root: { marginLeft: -2, marginRight: 0, alignItems: 'center' },
        label: { fontSize: '0.875rem', color: '#C9D4EA' },
      },
    },
    MuiCheckbox: {
      defaultProps: { color: 'primary' },
      styleOverrides: { root: { padding: 6, color: '#4A5B80' } },
    },
    MuiRadio: { defaultProps: { color: 'primary' }, styleOverrides: { root: { color: '#4A5B80' } } },
    MuiSwitch: {
      defaultProps: { color: 'primary' },
      styleOverrides: {
        switchBase: { '&.Mui-checked + .MuiSwitch-track': { backgroundColor: accent[500], opacity: 1 } },
        track: { backgroundColor: '#22355E', opacity: 1 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 10, border: '1px solid', alignItems: 'center', fontSize: '0.8125rem' },
        standardSuccess: { backgroundColor: 'rgba(16,214,160,0.1)', color: '#7CEFCB', borderColor: 'rgba(16,214,160,0.25)', '& .MuiAlert-icon': { color: mint } },
        standardError: { backgroundColor: 'rgba(244,63,94,0.1)', color: '#fda4af', borderColor: 'rgba(244,63,94,0.25)', '& .MuiAlert-icon': { color: '#fb7185' } },
        standardWarning: { backgroundColor: 'rgba(245,158,11,0.1)', color: '#fcd34d', borderColor: 'rgba(245,158,11,0.25)', '& .MuiAlert-icon': { color: '#fbbf24' } },
        standardInfo: { backgroundColor: accent[50], color: accent[300], borderColor: 'rgba(22,139,255,0.3)', '& .MuiAlert-icon': { color: accent[400] } },
      },
    },
    MuiTableContainer: { styleOverrides: { root: { borderRadius: 14 } } },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: night.lineSoft, fontSize: '0.8125rem', paddingTop: 10, paddingBottom: 10 },
        head: {
          fontWeight: 500,
          fontSize: 12,
          color: night.muted,
          letterSpacing: 0,
          textTransform: 'none',
          backgroundColor: 'rgba(14,28,58,0.95)',
          borderColor: night.line,
          whiteSpace: 'nowrap',
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          transition: 'background-color .12s',
          '&.MuiTableRow-hover:hover': { backgroundColor: 'rgba(22,139,255,0.06)' },
          '&:last-child td': { borderBottom: 0 },
        },
      },
    },
    MuiTablePagination: { styleOverrides: { root: { borderTop: `1px solid ${night.line}`, color: night.muted } } },
    MuiTabs: {
      styleOverrides: {
        root: { minHeight: 40 },
        indicator: { backgroundImage: glow, height: 2, borderRadius: 2 },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          minHeight: 40,
          fontWeight: 550,
          fontSize: '0.8125rem',
          color: night.muted,
          '&.Mui-selected': { color: night.text },
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          borderColor: night.line,
          color: night.muted,
          fontWeight: 550,
          '&.Mui-selected': { backgroundColor: accent[50], color: accent[300], '&:hover': { backgroundColor: accent[100] } },
        },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: false },
      styleOverrides: {
        tooltip: {
          backgroundColor: night.popover,
          border: `1px solid ${night.line}`,
          color: night.text,
          fontSize: 12,
          fontWeight: 500,
          borderRadius: 7,
          padding: '6px 9px',
          boxShadow: popShadow,
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: 12,
          backgroundColor: night.popover,
          border: `1px solid ${night.line}`,
          boxShadow: popShadow,
          marginTop: 4,
          animation: `inkPop .16s ${ease} both`,
        },
        list: { padding: 4 },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          borderRadius: 7,
          fontSize: '0.8125rem',
          minHeight: 34,
          '&:hover': { backgroundColor: 'rgba(22,139,255,0.10)' },
          '&.Mui-selected': { backgroundColor: accent[50], color: accent[300], '&:hover': { backgroundColor: accent[100] } },
        },
      },
    },
    MuiPopover: { styleOverrides: { paper: { backgroundColor: night.popover, boxShadow: popShadow, border: `1px solid ${night.line}` } } },
    MuiAutocomplete: {
      styleOverrides: {
        paper: { borderRadius: 12, backgroundColor: night.popover, border: `1px solid ${night.line}`, boxShadow: popShadow },
        option: { fontSize: '0.8125rem', borderRadius: 7, margin: '0 4px' },
      },
    },
    MuiLinearProgress: {
      styleOverrides: { root: { borderRadius: 999, backgroundColor: 'rgba(120,150,255,0.12)' }, bar: { borderRadius: 999, backgroundImage: glow } },
    },
    MuiCircularProgress: { defaultProps: { color: 'inherit' } },
    MuiSkeleton: { styleOverrides: { root: { backgroundColor: 'rgba(120,150,255,0.08)' } } },
    MuiAvatar: {
      styleOverrides: { colorDefault: { backgroundColor: 'rgba(22,139,255,0.16)', color: '#DCE4F5', fontWeight: 600 } },
    },
    MuiBadge: { styleOverrides: { colorPrimary: { backgroundColor: accent[500], color: '#ffffff' } } },
    MuiDivider: { styleOverrides: { root: { borderColor: night.line } } },
    MuiAccordion: {
      styleOverrides: {
        root: { border: `1px solid ${night.line}`, backgroundColor: night.surface, boxShadow: 'none', '&:before': { display: 'none' } },
      },
    },
    MuiSnackbarContent: {
      styleOverrides: { root: { backgroundColor: night.popover, color: night.text, border: `1px solid ${night.line}`, borderRadius: 10 } },
    },
  },
})
