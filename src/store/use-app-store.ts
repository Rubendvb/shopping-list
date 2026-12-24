import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { DEFAULT_STORES } from '@/lib/stores'
import { toast } from '@/hooks/use-toast'
import { createListsSlice } from './slices/lists-slice'
import { createItemsSlice } from './slices/items-slice'
import { createPricesSlice } from './slices/prices-slice'
import { createCategoriesSlice } from './slices/categories-slice'
import { createStoresSlice } from './slices/stores-slice'
import type { AppStore, ImportDataInput } from './store-types'
import { migrateState, STORE_VERSION } from './migrations'

export { STORE_VERSION }

export const useAppStore = create<AppStore>()(
  persist(
    (...a) => ({
      ...createListsSlice(...a),
      ...createItemsSlice(...a),
      ...createPricesSlice(...a),
      ...createCategoriesSlice(...a),
      ...createStoresSlice(...a),

      importData: ({
        lists,
        items,
        categories,
        history,
        stores,
        priceHistory,
        productPrices,
        userTemplates,
      }: ImportDataInput) => {
        const [set] = a
        set((s) => ({
          lists,
          items,
          categories,
          history,
          stores: stores ?? DEFAULT_STORES,
          priceHistory: priceHistory ?? [],
          productPrices: productPrices ?? [],
          // Backups made before templates were exported must not erase the existing ones
          userTemplates: userTemplates ?? s.userTemplates,
        }))
      },
    }),
    {
      name: 'listafacil-storage',
      version: STORE_VERSION,
      migrate: migrateState,
      storage: createJSONStorage(() => {
        if (typeof window === 'undefined') {
          return { getItem: () => null, setItem: () => {}, removeItem: () => {} }
        }
        return {
          getItem: (key: string) => localStorage.getItem(key),
          setItem: (key: string, value: string) => {
            try {
              localStorage.setItem(key, value)
            } catch (e) {
              if (e instanceof DOMException && e.name === 'QuotaExceededError') {
                queueMicrotask(() =>
                  toast(
                    'Armazenamento cheio. Exporte um backup e limpe o histórico.',
                    'destructive'
                  )
                )
              }
            }
          },
          removeItem: (key: string) => localStorage.removeItem(key),
        }
      }),
    }
  )
)
