import AccessAlarmOutlinedIcon from '@mui/icons-material/AccessAlarmOutlined'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded'
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded'
import PhoneInTalkOutlinedIcon from '@mui/icons-material/PhoneInTalkOutlined'
import QueryStatsRoundedIcon from '@mui/icons-material/QueryStatsRounded'
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded'
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded'
import {
  Box,
  Button,
  ButtonBase,
  Fade,
  IconButton,
  InputBase,
  Paper,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { keyframes, useTheme } from '@mui/material/styles'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'

import { api } from '../services/api/client'
import { useAuth } from '../store/auth-context'

type Message = { role: 'user' | 'assistant'; content: string; at: Date; error?: boolean; question?: string }
type Status = { enabled: boolean; online: boolean }

const INK = '#0f172a'
const LINE = '#e6e8ec'
const MUTED = '#64748b'

const SUGGESTIONS = [
  { icon: AccessAlarmOutlinedIcon, text: 'Which follow-ups are overdue?' },
  { icon: TrendingUpRoundedIcon, text: 'Which lead source brings the most value?' },
  { icon: PhoneInTalkOutlinedIcon, text: 'Show the latest calls with leads' },
  { icon: QueryStatsRoundedIcon, text: 'How many leads came in this month, by status?' },
]

const shimmer = keyframes`
  0% { background-position: -200px 0; }
  100% { background-position: 200px 0; }
`

const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** **bold** inside a line. */
function inline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <Box component="strong" key={i} sx={{ fontWeight: 600, color: INK }}>
        {part.slice(2, -2)}
      </Box>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  )
}

/** Paragraphs plus "- " and "1. " lists — the only formatting the assistant uses. */
function Rich({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  const flush = () => {
    if (!list) return
    const { ordered, items } = list
    blocks.push(
      <Box
        key={blocks.length}
        component={ordered ? 'ol' : 'ul'}
        sx={{ m: 0, pl: 2.5, display: 'grid', gap: 0.5, '& li::marker': { color: MUTED } }}
      >
        {items.map((item, i) => (
          <li key={i}>{inline(item)}</li>
        ))}
      </Box>,
    )
    list = null
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const bullet = /^[-*•]\s+(.*)$/.exec(line)
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line)
    if (bullet || numbered) {
      const ordered = Boolean(numbered)
      if (list && list.ordered !== ordered) flush()
      list ??= { ordered, items: [] }
      list.items.push((bullet ?? numbered)![1])
      continue
    }
    flush()
    if (line) blocks.push(<Box key={blocks.length}>{inline(line)}</Box>)
  }
  flush()
  return <Stack spacing={1}>{blocks}</Stack>
}

function AssistantMark({ size = 28 }: { size?: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: size > 30 ? 2.5 : 2,
        bgcolor: INK,
        color: '#fff',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <InsightsRoundedIcon sx={{ fontSize: size * 0.58 }} />
    </Box>
  )
}

function AssistantMessage({ message, onRetry }: { message: Message; onRetry: (q: string) => void }) {
  const [copied, setCopied] = useState(false)
  if (message.error) {
    return (
      <Box sx={{ border: 1, borderColor: '#fecaca', bgcolor: '#fef2f2', borderRadius: 2, p: 1.5 }}>
        <Typography variant="body2" sx={{ color: '#991b1b' }}>
          {message.content}
        </Typography>
        {message.question && (
          <Button
            size="small"
            startIcon={<ReplayRoundedIcon fontSize="small" />}
            onClick={() => onRetry(message.question!)}
            sx={{ mt: 1, minHeight: 28, color: '#991b1b', px: 1 }}
          >
            Try again
          </Button>
        )}
      </Box>
    )
  }
  return (
    <Box sx={{ '&:hover .msg-actions': { opacity: 1 } }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.75 }}>
        <AssistantMark size={20} />
        <Typography sx={{ fontSize: 12, fontWeight: 600, color: INK }}>Assistant</Typography>
        <Typography sx={{ fontSize: 12, color: MUTED }}>{time(message.at)}</Typography>
        <Box sx={{ flex: 1 }} />
        <Tooltip title={copied ? 'Copied' : 'Copy answer'}>
          <IconButton
            className="msg-actions"
            size="small"
            aria-label="Copy answer"
            onClick={() => {
              void navigator.clipboard?.writeText(message.content)
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1500)
            }}
            sx={{ opacity: { xs: 1, md: 0 }, transition: 'opacity .15s', color: MUTED, p: 0.5 }}
          >
            {copied ? <CheckRoundedIcon sx={{ fontSize: 16 }} /> : <ContentCopyRoundedIcon sx={{ fontSize: 15 }} />}
          </IconButton>
        </Tooltip>
      </Stack>
      <Box sx={{ fontSize: 14, lineHeight: 1.6, color: '#334155', pl: 3.5, wordBreak: 'break-word' }}>
        <Rich text={message.content} />
      </Box>
    </Box>
  )
}

function Working() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(id)
  }, [])
  const step = seconds < 4 ? 'Reading the question' : seconds < 12 ? 'Looking through your records' : 'Putting the answer together'
  const bar = {
    height: 10,
    borderRadius: 1,
    background: `linear-gradient(90deg, #eef1f5 0px, #f8fafc 80px, #eef1f5 160px)`,
    backgroundSize: '400px 100%',
    animation: `${shimmer} 1.4s infinite linear`,
  }
  return (
    <Box aria-live="polite">
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <AssistantMark size={20} />
        <Typography sx={{ fontSize: 12, fontWeight: 600, color: INK }}>{step}…</Typography>
        <Typography sx={{ fontSize: 12, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>{seconds}s</Typography>
      </Stack>
      <Stack spacing={0.75} sx={{ pl: 3.5 }}>
        <Box sx={{ ...bar, width: '92%' }} />
        <Box sx={{ ...bar, width: '76%' }} />
        <Box sx={{ ...bar, width: '54%' }} />
      </Stack>
    </Box>
  )
}

/** Floating assistant (bottom right). Answers questions from the live CRM records the user may see. */
export function AiAssistant() {
  const { user } = useAuth()
  const theme = useTheme()
  const phone = useMediaQuery(theme.breakpoints.down('sm'))
  const allowed = Boolean(user?.permissions.includes('leads.read'))
  const [status, setStatus] = useState<Status | null>(null)
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!allowed) return
    api
      .get<Status>('/api/v1/assistant/status')
      .then((r) => setStatus(r.data))
      .catch(() => setStatus(null))
  }, [allowed, open])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 50)
  }, [open])

  // Ctrl+/ (or ⌘/) opens and closes the assistant; Esc closes it.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault()
        setOpen((v) => !v)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!allowed || !status?.enabled) return null
  const online = status.online
  const firstName = user?.full_name?.split(' ')[0]

  async function send(text: string) {
    const question = text.trim()
    if (!question || busy) return
    const history = messages
      .filter((m) => !m.error)
      .slice(-12)
      .map(({ role, content }) => ({ role, content }))
    setMessages((prev) => [...prev.filter((m) => !(m.error && m.question === question)), { role: 'user', content: question, at: new Date() }])
    setInput('')
    setBusy(true)
    try {
      const r = await api.post<{ answer: string }>('/api/v1/assistant/ask', { question, history })
      setMessages((prev) => [...prev, { role: 'assistant', content: r.data.answer, at: new Date() }])
    } catch (error) {
      const content = error instanceof Error ? error.message : 'Something went wrong. Please try again.'
      setMessages((prev) => [...prev, { role: 'assistant', content, at: new Date(), error: true, question }])
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }

  return (
    <>
      <Fade in={open} unmountOnExit timeout={{ enter: 160, exit: 120 }}>
        <Paper
          role="dialog"
          aria-label="CRM assistant"
          elevation={0}
          sx={{
            position: 'fixed',
            zIndex: (t) => t.zIndex.modal - 1,
            right: phone ? 0 : 24,
            left: phone ? 0 : 'auto',
            bottom: phone ? 0 : 88,
            width: phone ? '100%' : 400,
            height: phone ? '88dvh' : 'min(600px, calc(100dvh - 120px))',
            display: 'flex',
            flexDirection: 'column',
            border: `1px solid ${LINE}`,
            borderRadius: phone ? '16px 16px 0 0' : 3,
            overflow: 'hidden',
            boxShadow: '0 24px 48px -12px rgba(15, 23, 42, 0.18), 0 2px 6px rgba(15, 23, 42, 0.06)',
          }}
        >
          {/* Header */}
          <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 2, py: 1.5, borderBottom: `1px solid ${LINE}` }}>
            <AssistantMark size={32} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600, fontSize: 15, color: INK, lineHeight: 1.3 }}>CRM Assistant</Typography>
              <Stack direction="row" alignItems="center" spacing={0.75}>
                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: online ? '#10b981' : '#f59e0b' }} />
                <Typography sx={{ fontSize: 12, color: MUTED }}>
                  {online ? 'Live data · read only' : 'Unavailable right now'}
                </Typography>
              </Stack>
            </Box>
            {messages.length > 0 && (
              <Tooltip title="New conversation">
                <IconButton size="small" aria-label="New conversation" onClick={() => setMessages([])} sx={{ color: MUTED }}>
                  <EditNoteRoundedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Close (Esc)">
              <IconButton size="small" aria-label="Close assistant" onClick={() => setOpen(false)} sx={{ color: MUTED }}>
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>

          {/* Conversation */}
          <Stack ref={listRef} spacing={2.5} sx={{ flex: 1, overflowY: 'auto', px: 2, py: 2.5, bgcolor: '#fff' }}>
            {messages.length === 0 && (
              <Box>
                <Typography sx={{ fontSize: 18, fontWeight: 600, color: INK, letterSpacing: '-0.01em' }}>
                  {firstName ? `What do you need, ${firstName}?` : 'What do you need?'}
                </Typography>
                <Typography variant="body2" sx={{ color: MUTED, mt: 0.5, mb: 2.5 }}>
                  Ask about leads, follow-ups, calls or the pipeline. Answers use only the records you can see.
                </Typography>
                <Typography sx={{ fontSize: 11, fontWeight: 600, color: MUTED, letterSpacing: '0.06em', textTransform: 'uppercase', mb: 1 }}>
                  Try asking
                </Typography>
                <Box sx={{ border: `1px solid ${LINE}`, borderRadius: 2, overflow: 'hidden' }}>
                  {SUGGESTIONS.map(({ icon: Icon, text }, i) => (
                    <ButtonBase
                      key={text}
                      onClick={() => void send(text)}
                      disabled={!online}
                      sx={{
                        width: '100%',
                        justifyContent: 'flex-start',
                        gap: 1.5,
                        px: 1.5,
                        py: 1.25,
                        textAlign: 'left',
                        borderTop: i ? `1px solid ${LINE}` : 0,
                        color: INK,
                        fontSize: 13.5,
                        fontFamily: 'inherit',
                        '&:hover': { bgcolor: '#f8fafc' },
                        '&:hover .go': { opacity: 1, transform: 'translateX(0)' },
                        '&:focus-visible': { bgcolor: '#f1f5f9' },
                      }}
                    >
                      <Icon sx={{ fontSize: 18, color: MUTED }} />
                      <Box sx={{ flex: 1 }}>{text}</Box>
                      <ArrowForwardRoundedIcon
                        className="go"
                        sx={{ fontSize: 16, color: 'primary.main', opacity: 0, transform: 'translateX(-4px)', transition: 'all .15s' }}
                      />
                    </ButtonBase>
                  ))}
                </Box>
              </Box>
            )}
            {messages.map((m, i) =>
              m.role === 'user' ? (
                <Stack key={i} alignItems="flex-end">
                  <Box
                    sx={{
                      maxWidth: '85%',
                      bgcolor: 'primary.main',
                      color: '#fff',
                      px: 1.5,
                      py: 1,
                      borderRadius: '12px 12px 4px 12px',
                      fontSize: 14,
                      lineHeight: 1.5,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    {m.content}
                  </Box>
                  <Typography sx={{ fontSize: 11, color: MUTED, mt: 0.5 }}>{time(m.at)}</Typography>
                </Stack>
              ) : (
                <AssistantMessage key={i} message={m} onRetry={(q) => void send(q)} />
              ),
            )}
            {busy && <Working />}
          </Stack>

          {/* Composer */}
          <Box sx={{ p: 1.5, pt: 1, bgcolor: '#fff' }}>
            <Box
              component="form"
              onSubmit={(e) => {
                e.preventDefault()
                void send(input)
              }}
              sx={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: 1,
                border: '1px solid #cbd5e1',
                borderRadius: 2.5,
                pl: 1.5,
                pr: 0.75,
                py: 0.75,
                transition: 'border-color .15s, box-shadow .15s',
                '&:focus-within': { borderColor: 'primary.main', boxShadow: '0 0 0 3px rgba(29, 78, 216, 0.12)' },
              }}
            >
              <InputBase
                inputRef={inputRef}
                multiline
                maxRows={4}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, 1000))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void send(input)
                  }
                }}
                placeholder={online ? 'Ask a question…' : 'The assistant is unavailable'}
                disabled={!online}
                sx={{ flex: 1, fontSize: 14, py: 0.5 }}
                inputProps={{ 'aria-label': 'Ask the CRM assistant' }}
              />
              <IconButton
                type="submit"
                aria-label="Send"
                disabled={busy || !online || !input.trim()}
                sx={{
                  width: 32,
                  height: 32,
                  bgcolor: 'primary.main',
                  color: '#fff',
                  '&:hover': { bgcolor: 'primary.dark' },
                  '&.Mui-disabled': { bgcolor: '#e2e8f0', color: '#94a3b8' },
                }}
              >
                <ArrowUpwardRoundedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Box>
            <Typography sx={{ fontSize: 11, color: '#94a3b8', mt: 0.75, px: 0.5 }}>
              Enter to send · Shift + Enter for a new line
            </Typography>
          </Box>
        </Paper>
      </Fade>

      {!(phone && open) && (
        <Tooltip title={open ? 'Close assistant' : 'CRM Assistant (Ctrl + /)'} placement="left">
          <ButtonBase
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Close assistant' : 'Open CRM assistant'}
            aria-expanded={open}
            sx={{
              position: 'fixed',
              zIndex: (t) => t.zIndex.modal - 1,
              right: phone ? 16 : 24,
              bottom: phone ? 16 : 24,
              height: 48,
              minWidth: 48,
              px: open || phone ? 0 : 2,
              gap: 1,
              borderRadius: 999,
              bgcolor: INK,
              color: '#fff',
              fontSize: 14,
              fontWeight: 600,
              fontFamily: 'inherit',
              boxShadow: '0 8px 20px -6px rgba(15, 23, 42, 0.45)',
              transition: 'background-color .15s, transform .15s',
              '&:hover': { bgcolor: '#1e293b', transform: 'translateY(-1px)' },
              '&:focus-visible': { outline: '2px solid #1d4ed8', outlineOffset: 2 },
            }}
          >
            {open ? <CloseRoundedIcon sx={{ fontSize: 22 }} /> : <InsightsRoundedIcon sx={{ fontSize: 22 }} />}
            {!open && !phone && <span>Ask CRM</span>}
            {!open && (
              <Box
                sx={{
                  position: 'absolute',
                  top: 4,
                  right: phone ? 4 : 6,
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  bgcolor: online ? '#10b981' : '#f59e0b',
                  border: `2px solid ${INK}`,
                }}
              />
            )}
          </ButtonBase>
        </Tooltip>
      )}
    </>
  )
}
