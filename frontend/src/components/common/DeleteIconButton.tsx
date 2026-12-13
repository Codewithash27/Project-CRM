import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteForeverOutlined'
import { IconButton, Tooltip } from '@mui/material'
import type { MouseEvent } from 'react'

type DeleteIconButtonProps = {
  onClick: (e: MouseEvent) => void
  disabled?: boolean
  tooltip?: string
  size?: 'small' | 'medium'
}

/**
 * Soft red trash control — matches other row action icons (no heavy border box).
 */
export function DeleteIconButton({
  onClick,
  disabled = false,
  tooltip = 'Delete',
  size = 'small',
}: DeleteIconButtonProps) {
  return (
    <Tooltip title={tooltip}>
      <span>
        <IconButton
          size={size}
          disabled={disabled}
          aria-label={tooltip}
          onClick={(e) => {
            e.stopPropagation()
            onClick(e)
          }}
          sx={{
            width: 32,
            height: 32,
            borderRadius: '8px',
            color: '#64779C',
            '&:hover': { bgcolor: 'rgba(244,63,94,0.14)', color: '#fb7185' },
            '&.Mui-disabled': { opacity: 0.4, color: '#91A3C5' },
          }}
        >
          <DeleteOutlineRoundedIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </span>
    </Tooltip>
  )
}
