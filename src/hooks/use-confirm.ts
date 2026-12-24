'use client'
import { useState, useCallback } from 'react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import React from 'react'

interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'default' | 'destructive'
}

interface ConfirmState {
  open: boolean
  options: ConfirmOptions
  resolve: (ok: boolean) => void
}

export function useConfirm() {
  const [state, setState] = useState<ConfirmState | null>(null)

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setState({ open: true, options, resolve })
    })
  }, [])

  function handleConfirm() {
    state?.resolve(true)
    setState(null)
  }

  function handleCancel() {
    state?.resolve(false)
    setState(null)
  }

  const ConfirmDialogNode = state
    ? React.createElement(ConfirmDialog, {
        open: state.open,
        onOpenChange: (open: boolean) => {
          if (!open) handleCancel()
        },
        title: state.options.title,
        description: state.options.description,
        confirmLabel: state.options.confirmLabel,
        cancelLabel: state.options.cancelLabel,
        variant: state.options.variant,
        onConfirm: handleConfirm,
      })
    : null

  return { confirm, ConfirmDialog: ConfirmDialogNode }
}
