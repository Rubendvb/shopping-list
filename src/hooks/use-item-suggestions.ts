import { useMemo } from 'react'
import { useAppStore } from '@/store/use-app-store'
import { useShallow } from 'zustand/react/shallow'
import { normalizeUnit } from '@/lib/units'
import { normalizeText } from '@/lib/utils'
import type { Unit } from '@/lib/units'

export interface ItemSuggestion {
  productKey: string
  displayName: string
  categoryId?: string
  unit?: Unit
  storeId?: string
  /** best known price in cents */
  price?: number
}

type Candidate = ItemSuggestion & { updatedAt?: string }

// Computed at module load — day-level precision is fine for recency scoring
const RECENCY_CUTOFF = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()

export function useItemSuggestions(query: string): ItemSuggestion[] {
  const productPrices = useAppStore(useShallow((s) => s.productPrices))
  const items = useAppStore(useShallow((s) => s.items))

  // P4: build candidate map once per source data change — O(n), memoized
  const candidateMap = useMemo(() => {
    const map = new Map<string, Candidate>()

    for (const p of productPrices) {
      const existing = map.get(p.productKey)
      if (!existing) {
        map.set(p.productKey, {
          productKey: p.productKey,
          displayName: p.productName,
          storeId: p.storeId,
          price: p.price,
          updatedAt: p.updatedAt,
        })
      } else {
        const betterPrice = existing.price === undefined || p.price < existing.price
        const newerDate = !existing.updatedAt || (p.updatedAt && p.updatedAt > existing.updatedAt)
        if (betterPrice || newerDate) {
          map.set(p.productKey, {
            ...existing,
            storeId: betterPrice ? p.storeId : existing.storeId,
            price: betterPrice ? p.price : existing.price,
            updatedAt: newerDate ? p.updatedAt : existing.updatedAt,
          })
        }
      }
    }

    for (const item of items) {
      const key = item.name.toLowerCase().trim()
      const unit = normalizeUnit(item.unit)
      const existing = map.get(key)
      if (existing) {
        map.set(key, {
          ...existing,
          categoryId: existing.categoryId ?? item.categoryId,
          unit: existing.unit ?? unit,
        })
      } else {
        map.set(key, {
          productKey: key,
          displayName: item.name,
          categoryId: item.categoryId,
          unit,
        })
      }
    }

    return map
  }, [productPrices, items])

  // P4: filter/sort runs per keystroke but candidateMap stays memoized across keystrokes
  return useMemo(() => {
    const q = normalizeText(query.trim())
    if (q.length < 1) return []

    const prefixRecent: Candidate[] = []
    const prefix: Candidate[] = []
    const containsRecent: Candidate[] = []
    const contains: Candidate[] = []

    for (const s of candidateMap.values()) {
      const nk = normalizeText(s.productKey)
      if (!nk.includes(q)) continue
      const recent = s.updatedAt !== undefined && s.updatedAt >= RECENCY_CUTOFF
      if (nk.startsWith(q)) {
        if (recent) prefixRecent.push(s)
        else prefix.push(s)
      } else {
        if (recent) containsRecent.push(s)
        else contains.push(s)
      }
    }

    const byName = (a: Candidate, b: Candidate) => a.displayName.localeCompare(b.displayName, 'pt')
    prefixRecent.sort(byName)
    prefix.sort(byName)
    containsRecent.sort(byName)
    contains.sort(byName)

    return [...prefixRecent, ...prefix, ...containsRecent, ...contains].slice(0, 6)
  }, [candidateMap, query])
}
