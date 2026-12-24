import { DEFAULT_CATEGORIES } from '@/lib/categories'
import { DEFAULT_STORES } from '@/lib/stores'
import type {
  Store,
  ProductPrice,
  PriceRecord,
  Item,
  Category,
  List,
  PurchaseHistory,
} from '@/types'
import type { UserTemplate } from '@/lib/templates'
import { dedupeProductPrices } from './helpers'

/** Bump when the persisted shape changes, and add a `fromVersion < N` step to `migrateState`. */
export const STORE_VERSION = 7

/** Data fields of the store — what is persisted and backed up. */
export interface PersistedState {
  lists: List[]
  items: Item[]
  categories: Category[]
  history: PurchaseHistory[]
  stores: Store[]
  priceHistory: PriceRecord[]
  productPrices: ProductPrice[]
  userTemplates: UserTemplate[]
}

function withMissingDefaults<T extends { id: string }>(current: T[] | undefined, defaults: T[]) {
  const existingIds = new Set(current?.map((x) => x.id))
  return [...(current ?? []), ...defaults.filter((d) => !existingIds.has(d.id))]
}

/**
 * Upgrades data saved by an older version of the app to the current shape.
 * Pure: the input is never mutated. Used by both the persist middleware and the backup import.
 */
export function migrateState(persisted: unknown, fromVersion: number): PersistedState {
  const state = { ...(persisted as PersistedState) }

  if (fromVersion < 1) {
    state.categories = withMissingDefaults(
      state.categories.map((c) =>
        c.id === 'cat-mercado' ? { ...c, name: 'Mercearia', icon: '🥫' } : c
      ),
      DEFAULT_CATEGORIES
    )
  }
  if (fromVersion < 2) {
    const counters: Record<string, number> = {}
    state.items = state.items.map((item) => {
      if (item.order !== undefined) return item
      counters[item.listId] = counters[item.listId] ?? 0
      const order = counters[item.listId]++
      return { ...item, order }
    })
  }
  if (fromVersion < 3) {
    if (!state.priceHistory) state.priceHistory = []
  }
  if (fromVersion < 4) {
    // Covers v2 → v3 (stores introduced) and v3 → v4 (more default stores)
    state.stores = withMissingDefaults(state.stores, DEFAULT_STORES)
  }
  if (fromVersion < 5) {
    const byKey = new Map<string, ProductPrice>()
    const sorted = [...(state.priceHistory ?? [])].sort((a, b) =>
      a.recordedAt.localeCompare(b.recordedAt)
    )
    for (const r of sorted) {
      byKey.set(`${r.productKey}::${r.storeId}`, {
        productKey: r.productKey,
        productName: r.productName,
        storeId: r.storeId,
        price: r.price,
        updatedAt: r.recordedAt,
      })
    }
    state.productPrices = [...byKey.values()]
  }
  if (fromVersion < 6) {
    if (!state.userTemplates) state.userTemplates = []
  }
  if (fromVersion < 7) {
    // Renaming an item onto an existing product used to leave two prices for the same store
    state.productPrices = dedupeProductPrices(state.productPrices ?? [])
  }
  return state
}
