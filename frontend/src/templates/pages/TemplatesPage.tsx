import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import CheckIcon from '@mui/icons-material/Check'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'

import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ErrorAlert } from '../../components/common/ErrorAlert'
import { LoadingScreen } from '../../components/common/LoadingScreen'
import { toolbarPrimarySx } from '../../components/common/toolbarStyles'
import { ApiError } from '../../services/api/errors'
import { api } from '../../services/api/client'
import {
  DEFAULT_TEMPLATE_COLOR,
  DEFAULT_TEMPLATE_TYPE,
  TEMPLATE_COLORS,
  TEMPLATE_TYPES,
  TemplatePreview,
  useTemplateImage,
} from '../preview'
import { PageTitle } from '../../components/common/ui'

interface TemplateItem {
  id: string
  title: string
  template_type: string
  message: string
  color: string
  has_image: boolean
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const NEW_TEMPLATE_TYPE = '__new__'

/** 32px tall, same height as the add-template toolbar icon. */
const typeFilterSx = {
  width: { xs: 168, sm: 200 },
  '& .MuiOutlinedInput-root': {
    height: 32,
    minHeight: 32,
    borderRadius: '8px',
    fontSize: 13,
    bgcolor: 'rgba(14,28,58,0.6)',
  },
  '& .MuiInputLabel-root': {
    fontSize: 13,
    lineHeight: '16px',
  },
  '& .MuiSelect-select': {
    minHeight: '0 !important',
    height: 32,
    display: 'flex',
    alignItems: 'center',
    py: '0 !important',
    boxSizing: 'border-box',
  },
  '& .MuiSelect-icon': {
    fontSize: 18,
    top: 'calc(50% - 9px)',
  },
}

function TemplateCard({
  item,
  disabled,
  onView,
  onEdit,
  onDelete,
}: {
  item: TemplateItem
  disabled: boolean
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const imageUrl = useTemplateImage(item.has_image ? item.id : null)
  return (
    <TemplatePreview
      title={item.title}
      message={item.message}
      imageUrl={imageUrl}
      color={item.color || DEFAULT_TEMPLATE_COLOR}
      compact
      actions={
        <Stack direction="row" spacing={0.25}>
          <Tooltip title="View">
            <IconButton size="small" aria-label={`View ${item.title}`} onClick={onView} sx={{ color: '#fff', p: 0.5 }}>
              <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Edit">
            <IconButton size="small" aria-label={`Edit ${item.title}`} disabled={disabled} onClick={onEdit} sx={{ color: '#fff', p: 0.5 }}>
              <EditOutlinedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton size="small" aria-label={`Delete ${item.title}`} disabled={disabled} onClick={onDelete} sx={{ color: '#fff', p: 0.5 }}>
              <DeleteOutlineIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        </Stack>
      }
    />
  )
}

function TemplateViewDialog({
  item,
  onClose,
}: {
  item: TemplateItem | null
  onClose: () => void
}) {
  const imageUrl = useTemplateImage(item?.has_image ? item.id : null)
  return (
    <Dialog open={Boolean(item)} onClose={onClose} fullWidth maxWidth="sm" scroll="paper">
      <DialogContent sx={{ pt: 2.5 }}>
        {item ? (
          <TemplatePreview
            title={item.title}
            message={item.message}
            imageUrl={imageUrl}
            color={item.color || DEFAULT_TEMPLATE_COLOR}
          />
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}

export function TemplatesPage() {
  const theme = useTheme()
  const phone = useMediaQuery(theme.breakpoints.down('sm'))
  const [items, setItems] = useState<TemplateItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<TemplateItem | null>(null)
  const [title, setTitle] = useState('')
  const [templateType, setTemplateType] = useState<string>(DEFAULT_TEMPLATE_TYPE)
  const [customType, setCustomType] = useState('')
  const [message, setMessage] = useState('')
  const [color, setColor] = useState<string>(DEFAULT_TEMPLATE_COLOR)
  const [file, setFile] = useState<File | null>(null)
  const [filePreview, setFilePreview] = useState('')
  const [removeImage, setRemoveImage] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<TemplateItem | null>(null)
  const [viewing, setViewing] = useState<TemplateItem | null>(null)
  const [typeFilter, setTypeFilter] = useState('')
  const storedImage = useTemplateImage(editing?.has_image && !removeImage && !file ? editing.id : null)
  const filterTypes = useMemo(() => {
    const names = items.map((item) => item.template_type).filter(Boolean)
    return Array.from(new Set(names)).sort((a, b) => {
      if (a === 'General') return -1
      if (b === 'General') return 1
      return a.localeCompare(b)
    })
  }, [items])
  const visibleItems = useMemo(
    () => (typeFilter ? items.filter((item) => item.template_type === typeFilter) : items),
    [items, typeFilter],
  )
  const typeOptions = useMemo(() => {
    const extras = items
      .map((item) => item.template_type)
      .filter((item) => item && !TEMPLATE_TYPES.includes(item as (typeof TEMPLATE_TYPES)[number]))
    return [...TEMPLATE_TYPES, ...Array.from(new Set(extras)).sort((a, b) => a.localeCompare(b))]
  }, [items])

  const load = useCallback(async () => {
    setError('')
    try {
      const result = await api.get<{ items: TemplateItem[] }>('/api/v1/message-templates')
      setItems(result.data.items)
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not load templates.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!file) {
      setFilePreview('')
      return
    }
    const url = URL.createObjectURL(file)
    setFilePreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function closeForm() {
    if (saving) return
    setOpen(false)
    setEditing(null)
    setTitle('')
    setTemplateType(DEFAULT_TEMPLATE_TYPE)
    setCustomType('')
    setMessage('')
    setColor(DEFAULT_TEMPLATE_COLOR)
    setFile(null)
    setRemoveImage(false)
  }

  function openCreate() {
    setEditing(null)
    setTitle('')
    setTemplateType(DEFAULT_TEMPLATE_TYPE)
    setCustomType('')
    setMessage('')
    setColor(DEFAULT_TEMPLATE_COLOR)
    setFile(null)
    setRemoveImage(false)
    setError('')
    setOpen(true)
  }

  function openEdit(item: TemplateItem) {
    setEditing(item)
    setTitle(item.title)
    setTemplateType(item.template_type || DEFAULT_TEMPLATE_TYPE)
    setCustomType('')
    setMessage(item.message)
    setColor(item.color || DEFAULT_TEMPLATE_COLOR)
    setFile(null)
    setRemoveImage(false)
    setError('')
    setOpen(true)
  }

  function onPickImage(next: File | null) {
    if (!next) {
      setFile(null)
      return
    }
    if (next.size > MAX_IMAGE_BYTES) {
      setError('Image must be 5 MB or smaller.')
      return
    }
    setError('')
    setFile(next)
    setRemoveImage(false)
  }

  async function onSave(event: FormEvent) {
    event.preventDefault()
    if (title.trim().length < 2) {
      setError('Enter a title.')
      return
    }
    if (!message.trim()) {
      setError('Enter the message.')
      return
    }
    const chosenType = templateType === NEW_TEMPLATE_TYPE ? customType.trim() : templateType
    if (chosenType.length < 2) {
      setError('Enter a type.')
      return
    }
    const body = new FormData()
    body.set('title', title.trim())
    body.set('template_type', chosenType)
    body.set('message', message.trim())
    body.set('color', color)
    if (file) body.set('image', file)
    if (editing) body.set('remove_image', removeImage ? 'true' : 'false')
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (editing) {
        await api.patchForm<TemplateItem>(`/api/v1/message-templates/${editing.id}`, body)
      } else {
        await api.postForm<TemplateItem>('/api/v1/message-templates', body)
        setNotice('Template saved.')
      }
      setOpen(false)
      setEditing(null)
      setTitle('')
      setTemplateType(DEFAULT_TEMPLATE_TYPE)
      setCustomType('')
      setMessage('')
      setColor(DEFAULT_TEMPLATE_COLOR)
      setFile(null)
      setRemoveImage(false)
      await load()
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not save this template.')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.delete(`/api/v1/message-templates/${deleteTarget.id}`)
      setNotice('Template deleted successfully.')
      setDeleteTarget(null)
      await load()
    } catch (requestError) {
      setDeleteTarget(null)
      setError(requestError instanceof ApiError ? requestError.message : 'Could not delete this template.')
    } finally {
      setSaving(false)
    }
  }

  const previewImage = filePreview || (removeImage ? '' : storedImage)

  if (loading && items.length === 0) return <LoadingScreen />

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
        <PageTitle eyebrow="Workspace" title="Templates" subtitle="WhatsApp messages your team can send from Reminders, sent exactly as written." />
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          {items.length > 0 ? (
            <TextField
              select
              size="small"
              label="Type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={typeFilterSx}
            >
              <MenuItem value="">All</MenuItem>
              {filterTypes.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </TextField>
          ) : null}
          <Tooltip title="Add template">
            <IconButton size="small" color="primary" aria-label="Add template" onClick={openCreate} sx={toolbarPrimarySx}>
              <AddOutlinedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      {error ? <ErrorAlert message={error} /> : null}
      {notice ? (
        <Typography color="success.main" fontWeight={600}>
          {notice}
        </Typography>
      ) : null}

      {items.length === 0 ? (
        <Typography color="text.secondary">No templates yet. Add one to send it from Reminders.</Typography>
      ) : visibleItems.length === 0 ? (
        <Typography color="text.secondary">No templates of this type.</Typography>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
            alignItems: 'stretch',
            gap: 2,
          }}
        >
          {visibleItems.map((item) => (
            <TemplateCard
              key={item.id}
              item={item}
              disabled={saving}
              onView={() => setViewing(item)}
              onEdit={() => openEdit(item)}
              onDelete={() => setDeleteTarget(item)}
            />
          ))}
        </Box>
      )}

      <Dialog
        open={open}
        onClose={closeForm}
        fullScreen={phone}
        fullWidth
        maxWidth="md"
        scroll="paper"
        PaperProps={{ sx: { overflow: 'hidden' } }}
      >
        <Box
          component="form"
          onSubmit={(event) => void onSave(event)}
          sx={{
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            overflow: 'hidden',
            maxHeight: phone ? '100%' : 'calc(100vh - 64px)',
            height: phone ? '100%' : 'auto',
          }}
        >
          <DialogTitle sx={{ flexShrink: 0 }}>{editing ? 'Edit template' : 'Add template'}</DialogTitle>
          <DialogContent sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', '&&': { pt: 2.5 } }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2.5} sx={{ alignItems: 'stretch' }}>
              <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
                <TextField
                  select
                  label="Type"
                  value={templateType}
                  required
                  fullWidth
                  disabled={saving}
                  onChange={(event) => setTemplateType(event.target.value)}
                >
                  {typeOptions.map((item) => (
                    <MenuItem key={item} value={item}>
                      {item}
                    </MenuItem>
                  ))}
                  <MenuItem value={NEW_TEMPLATE_TYPE}>New type</MenuItem>
                </TextField>
                {templateType === NEW_TEMPLATE_TYPE ? (
                  <TextField
                    label="New type"
                    value={customType}
                    required
                    fullWidth
                    disabled={saving}
                    placeholder="Holi"
                    onChange={(event) => setCustomType(event.target.value)}
                  />
                ) : null}
                <TextField
                  label="Title"
                  value={title}
                  required
                  fullWidth
                  autoFocus
                  disabled={saving}
                  placeholder="Welcome message"
                  onChange={(event) => setTitle(event.target.value)}
                />
                <Stack spacing={1}>
                  <Typography variant="body2" fontWeight={600}>
                    Color
                  </Typography>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                    {TEMPLATE_COLORS.map((swatch) => {
                      const selected = swatch.value.toUpperCase() === color.toUpperCase()
                      return (
                        <Tooltip key={swatch.value} title={swatch.label}>
                          <IconButton
                            aria-label={swatch.label}
                            disabled={saving}
                            onClick={() => setColor(swatch.value)}
                            sx={{
                              width: 36,
                              height: 36,
                              bgcolor: swatch.value,
                              color: '#fff',
                              border: selected ? '2px solid #050B1A' : '2px solid transparent',
                              '&:hover': { bgcolor: swatch.value },
                            }}
                          >
                            {selected ? <CheckIcon sx={{ fontSize: 18 }} /> : null}
                          </IconButton>
                        </Tooltip>
                      )
                    })}
                  </Stack>
                </Stack>
                <Stack spacing={1}>
                  <Button variant="outlined" component="label" disabled={saving}>
                    Upload image
                    <input
                      hidden
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => onPickImage(event.target.files?.[0] ?? null)}
                    />
                  </Button>
                  {editing?.has_image && !file ? (
                    <Button type="button" color="inherit" disabled={saving} onClick={() => setRemoveImage((current) => !current)}>
                      {removeImage ? 'Keep current image' : 'Remove image'}
                    </Button>
                  ) : null}
                </Stack>
                <TextField
                  label="Message"
                  value={message}
                  required
                  fullWidth
                  multiline
                  minRows={4}
                  disabled={saving}
                  placeholder="Thank you for your enquiry."
                  helperText="This message is sent as written. A name or phone number is not added."
                  onChange={(event) => setMessage(event.target.value)}
                />
              </Stack>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600} sx={{ mb: 1 }}>
                  Preview
                </Typography>
                <TemplatePreview
                  title={title}
                  message={message}
                  imageUrl={previewImage}
                  color={color}
                />
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ flexShrink: 0 }}>
            <Button type="button" onClick={closeForm} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              Save
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <TemplateViewDialog item={viewing} onClose={() => setViewing(null)} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.title}?` : 'Delete template?'}
        description="This removes the template for the whole company."
        confirmLabel="Delete"
        loading={saving}
        onCancel={() => {
          if (!saving) setDeleteTarget(null)
        }}
        onConfirm={() => void confirmDelete()}
      />
    </Stack>
  )
}
