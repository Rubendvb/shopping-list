'use client'
import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn, formatCurrency } from '@/lib/utils'
import type { ItemSuggestion } from '@/hooks/use-item-suggestions'

interface ItemNameInputProps {
  value: string
  onChange: (value: string) => void
  onSelect: (suggestion: ItemSuggestion) => void
  suggestions: ItemSuggestion[]
  placeholder?: string
  autoFocus?: boolean
  /** Called when Enter is pressed with no active suggestion */
  onEnter?: () => void
  id?: string
  className?: string
  maxLength?: number
  /** Shows an X button that clears the whole field */
  clearable?: boolean
}

export function ItemNameInput({
  value,
  onChange,
  onSelect,
  suggestions,
  placeholder,
  autoFocus,
  onEnter,
  id,
  className,
  maxLength,
  clearable,
}: ItemNameInputProps) {
  const [open, setOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)

  const showDropdown = open && suggestions.length > 0

  // Reset cursor on suggestion list change (during render, so a stale index is never shown)
  const [prevSuggestions, setPrevSuggestions] = useState(suggestions)
  if (suggestions !== prevSuggestions) {
    setPrevSuggestions(suggestions)
    setActiveIdx(-1)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (showDropdown) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIdx((i) => Math.max(i - 1, -1))
        return
      }
      if (e.key === 'Enter' && activeIdx >= 0) {
        e.preventDefault()
        pick(suggestions[activeIdx])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        return
      }
    }
    if (e.key === 'Enter') {
      onEnter?.()
    }
  }

  function pick(s: ItemSuggestion) {
    onSelect(s)
    setOpen(false)
    inputRef.current?.focus()
  }

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        id={id}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={cn(clearable && 'pr-10', className)}
        autoComplete="off"
        maxLength={maxLength}
        role="combobox"
        aria-expanded={showDropdown}
        aria-haspopup="listbox"
        aria-autocomplete="list"
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={handleKeyDown}
      />
      {clearable && value && (
        <button
          type="button"
          aria-label="Limpar nome"
          // Keeps the focus on the input, so the mobile keyboard stays open
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {showDropdown && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--background)] py-1 shadow-lg"
        >
          {suggestions.map((s, i) => (
            <li
              key={s.productKey}
              role="option"
              aria-selected={i === activeIdx}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(s)
              }}
              onMouseEnter={() => setActiveIdx(i)}
              className={`flex cursor-pointer items-center gap-2 px-3 py-2.5 text-sm transition-colors md:py-2 ${
                i === activeIdx
                  ? 'bg-[var(--secondary)] text-[var(--foreground)]'
                  : 'hover:bg-[var(--secondary)]'
              }`}
            >
              <span className="flex-1 truncate">{s.displayName}</span>
              {s.price !== undefined && (
                <span className="shrink-0 tabular-nums text-xs text-[var(--muted-foreground)]">
                  {formatCurrency(s.price)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
