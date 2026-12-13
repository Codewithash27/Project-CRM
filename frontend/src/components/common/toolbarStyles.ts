/** Every toolbar control (icon buttons, search, filter chips) shares this height so rows line up. */
export const CONTROL_HEIGHT = 34
export const CONTROL_RADIUS = '10px'

/** Search box used in page toolbars. */
export const searchBoxSx = {
  alignItems: 'center',
  px: 1.25,
  height: CONTROL_HEIGHT,
  width: { xs: '100%', sm: 300 },
  order: { xs: -1, sm: 0 },
  borderRadius: CONTROL_RADIUS,
  border: '1px solid rgba(120,150,255,0.18)',
  bgcolor: 'rgba(6,14,32,0.6)',
  transition: 'border-color .15s, box-shadow .15s',
  '&:focus-within': { borderColor: '#168BFF', boxShadow: '0 0 0 3px rgba(22,139,255,0.18)' },
} as const

/** Quiet outlined toolbar icon (columns, import, settings…). */
export const toolbarIconSx = {
  width: CONTROL_HEIGHT,
  height: CONTROL_HEIGHT,
  borderRadius: CONTROL_RADIUS,
  border: '1px solid rgba(120,150,255,0.08)',
  bgcolor: '#0C1730',
  color: '#C9D4EA',
  transition: 'background-color .12s, border-color .12s, color .12s',
  '&:hover': { bgcolor: 'rgba(120,150,255,0.03)', borderColor: 'rgba(255,255,255,0.16)', color: '#F4F7FF' },
  '&.Mui-disabled': { bgcolor: 'rgba(120,150,255,0.03)', color: '#91A3C5' },
} as const

/** Same shape as toolbarIconSx; kept for older imports. */
export const toolbarIconOutlinedSx = toolbarIconSx

/** The one main action on a page (create). Aurora gradient. */
export const toolbarPrimarySx = {
  width: CONTROL_HEIGHT,
  height: CONTROL_HEIGHT,
  borderRadius: CONTROL_RADIUS,
  backgroundImage: 'linear-gradient(135deg, #168BFF 0%, #7652FF 100%)',
  color: '#ffffff',
  boxShadow: '0 6px 18px -8px rgba(22,139,255,0.8)',
  transition: 'filter .15s, box-shadow .2s, transform .12s',
  '&:hover': { filter: 'brightness(1.1)', color: '#ffffff', boxShadow: '0 8px 22px -10px rgba(22,139,255,0.95)' },
  '&:active': { transform: 'scale(0.94)' },
  '&.Mui-disabled': { backgroundImage: 'none', bgcolor: 'rgba(120,150,255,0.06)', color: '#4A5B80', boxShadow: 'none' },
} as const
