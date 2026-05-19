'use client'
import { useToastStore } from '@/hooks/use-toast'
import { ToastProvider, ToastViewport, Toast, ToastTitle, ToastClose } from './toast'
import { cn } from '@/lib/utils'

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)

  return (
    <ToastProvider swipeDirection="right">
      {toasts.map((t) => (
        <Toast
          key={t.id}
          open
          onOpenChange={(open) => !open && dismiss(t.id)}
          role={t.variant === 'destructive' ? 'alert' : 'status'}
          aria-live={t.variant === 'destructive' ? 'assertive' : 'polite'}
          aria-atomic="true"
          className={cn(
            t.variant === 'success' &&
              'border-green-300 bg-green-50 text-green-900 dark:bg-green-950 dark:border-green-800 dark:text-green-100',
            t.variant === 'destructive' &&
              'border-red-300 bg-red-50 text-red-900 dark:bg-red-950 dark:border-red-800 dark:text-red-100'
          )}
        >
          <div className="flex items-center gap-2 flex-1">
            <ToastTitle className="flex-1">{t.message}</ToastTitle>
            {t.action && (
              <button
                onClick={() => {
                  t.action!.onClick()
                  dismiss(t.id)
                }}
                className="shrink-0 text-xs font-semibold underline underline-offset-2 cursor-pointer hover:opacity-80 transition-opacity"
              >
                {t.action.label}
              </button>
            )}
          </div>
          <ToastClose />
        </Toast>
      ))}
      <ToastViewport aria-label="Notificações" />
    </ToastProvider>
  )
}
