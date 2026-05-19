'use client'
import { toast } from '@/hooks/use-toast'
import { formatCurrency } from '@/lib/utils'
import { normalizeUnit, unitAbbr } from '@/lib/units'
import { priorityOrder } from '@/app/dashboard/listas/[id]/components/item-card'
import type { List, Item, Category } from '@/types'
import type { SortMode } from '@/hooks/use-list-filters'

export function useShareList(
  list: List | undefined,
  listItems: Item[],
  { sortBy, categories }: { sortBy: SortMode; categories: Category[] }
) {
  function buildShareText(): string {
    if (!list) return ''
    const d = new Date()
    const day = String(d.getDate()).padStart(2, '0')
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const header = `${list.name} - ${day}/${month}`

    const sorted = [...listItems].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      if (sortBy === 'category') {
        const catA = categories.find((c) => c.id === a.categoryId)?.name ?? ''
        const catB = categories.find((c) => c.id === b.categoryId)?.name ?? ''
        return catA.localeCompare(catB)
      }
      if (a.isPurchased !== b.isPurchased) return a.isPurchased ? 1 : -1
      return priorityOrder[a.priority] - priorityOrder[b.priority]
    })

    const lines = sorted.map((item) => {
      const prefix = item.isPurchased ? '✓' : '□'
      const unit = normalizeUnit(item.unit)
      const qtyStr =
        unit && unit !== 'UN'
          ? `${item.quantity}${unitAbbr(unit)}`
          : item.quantity !== 1
            ? `${item.quantity}x`
            : ''
      const price = item.isPurchased
        ? (item.actualPrice ?? item.estimatedPrice)
        : item.estimatedPrice
      const totalCents = price !== undefined ? Math.round(price * item.quantity) : undefined
      const priceStr = totalCents !== undefined ? ` - ${formatCurrency(totalCents)}` : ''
      const namePart = qtyStr ? `${item.name} ${qtyStr}` : item.name
      return `${prefix} ${namePart}${priceStr}`
    })

    return [header, ...lines].join('\n')
  }

  async function shareList() {
    if (!list) return
    const text = buildShareText()
    const nav = window.navigator

    if ('share' in nav) {
      try {
        await nav.share({ title: list.name, text })
        toast('Lista compartilhada!', 'success')
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          toast('Não foi possível compartilhar a lista', 'destructive')
        }
      }
    } else {
      try {
        await window.navigator.clipboard.writeText(text)
        toast('Lista copiada para a área de transferência', 'success')
      } catch {
        toast('Não foi possível compartilhar a lista', 'destructive')
      }
    }
  }

  return { shareList }
}
