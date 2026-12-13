import { Box, Stack } from '@mui/material'
import { useTranslation } from 'react-i18next'

const bar = (width: number | string, height = 12) => ({
  width,
  height,
  borderRadius: '6px',
  background: 'linear-gradient(90deg, rgba(120,150,255,0.03) 0px, rgba(120,150,255,0.05) 120px, rgba(120,150,255,0.03) 240px)',
  backgroundSize: '800px 100%',
  animation: 'inkShimmer 1.3s infinite linear',
})

/** Skeleton of a page (header, cards, table) while data loads — no spinner. */
export function LoadingScreen({ fullPage = false }: { fullPage?: boolean }) {
  const { t } = useTranslation('common')
  return (
    <Box
      role="status"
      aria-live="polite"
      aria-label={t('loading')}
      sx={{ py: 1, animation: 'inkFade .3s both', ...(fullPage && { p: { xs: 2, md: 5 }, maxWidth: 1300, mx: 'auto' }) }}
    >
      <Stack spacing={1} sx={{ mb: 3 }}>
        <Box sx={bar(70, 10)} />
        <Box sx={bar(220, 26)} />
        <Box sx={bar('40%', 12)} />
      </Stack>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, mb: 3 }}>
        {[0, 1, 2, 3].map((i) => (
          <Box key={i} sx={{ p: 2, borderRadius: '14px', border: '1px solid rgba(120,150,255,0.14)', bgcolor: 'rgba(14,28,58,0.6)' }}>
            <Box sx={bar('50%', 10)} />
            <Box sx={{ ...bar('35%', 26), mt: 1.5 }} />
            <Box sx={{ ...bar('70%', 10), mt: 1.5 }} />
          </Box>
        ))}
      </Box>
      <Box sx={{ borderRadius: '14px', border: '1px solid rgba(120,150,255,0.14)', bgcolor: 'rgba(14,28,58,0.6)', overflow: 'hidden' }}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Stack key={i} direction="row" spacing={2} sx={{ alignItems: 'center', px: 2, py: 1.5, borderTop: i ? '1px solid rgba(120,150,255,0.05)' : 0 }}>
            <Box sx={{ ...bar(30, 30), borderRadius: '50%' }} />
            <Box sx={bar('22%')} />
            <Box sx={bar('14%')} />
            <Box sx={{ ...bar('10%'), display: { xs: 'none', md: 'block' } }} />
            <Box sx={{ ...bar('12%'), display: { xs: 'none', md: 'block' } }} />
          </Stack>
        ))}
      </Box>
    </Box>
  )
}
