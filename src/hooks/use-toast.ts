import { create } from 'zustand'

type ToastVariant = 'default' | 'success' | 'destructive'

export interface ToastAction {
  label: string
  onClick: () => void
}

interface ToastItem {
  id: string
  message: string
  variant: ToastVariant
  action?: ToastAction
}

interface ToastStore {
  toasts: ToastItem[]
  add: (message: string, variant: ToastVariant, action?: ToastAction) => void
  dismiss: (id: string) => void
}

const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  add: (message, variant, action) => {
    const id = Math.random().toString(36).slice(2)
    set((s) => ({ toasts: [...s.toasts, { id, message, variant, action }] }))
    setTimeout(
      () => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
      3000
    )
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export { useToastStore }

/** Call from anywhere — no hook rules required. */
export function toast(message: string, variant: ToastVariant = 'default', action?: ToastAction) {
  useToastStore.getState().add(message, variant, action)
}
