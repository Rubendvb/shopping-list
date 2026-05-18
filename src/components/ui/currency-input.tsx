'use client'
import { useRef } from 'react'
import { X } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'

interface CurrencyInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'type'
> {
  /** Value in cents (integer). Pass undefined for empty. */
  value: number | undefined
  /** Called with the new value in cents, or undefined when cleared. */
  onChange: (cents: number | undefined) => void
}

export function CurrencyInput({ value, onChange, className, ...props }: CurrencyInputProps) {
  const ref = useRef<HTMLInputElement>(null)

  const displayValue = value ? formatCurrency(value) : ''

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 11)
    const cents = digits ? parseInt(digits, 10) : undefined
    // 0 cents is not a meaningful price — treat it as empty
    onChange(cents || undefined)
    // Restore cursor to end after React re-renders the formatted value
    requestAnimationFrame(() => {
      if (ref.current) {
        const len = ref.current.value.length
        ref.current.setSelectionRange(len, len)
      }
    })
  }

  function handleClear() {
    onChange(undefined)
    ref.current?.focus()
  }

  return (
    <div className="relative w-full">
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        value={displayValue}
        onChange={handleChange}
        placeholder="R$ 0,00"
        className={cn(
          'flex h-9 w-full rounded-md border border-[var(--input)] bg-transparent px-3 py-1 text-sm shadow-sm transition-colors',
          'placeholder:text-[var(--muted-foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]',
          'disabled:cursor-not-allowed disabled:opacity-50',
          !!value && 'pr-8',
          className
        )}
        {...props}
      />
      {!!value && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Limpar valor"
          tabIndex={-1}
          className="absolute right-0 top-0 h-full px-2.5 flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
