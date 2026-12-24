import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '@/lib/categories'
import { DEFAULT_STORES } from '@/lib/stores'
import { resetAppStore } from '@/test/reset-app-store'
import { useAppStore } from './use-app-store'
import { migrateState, STORE_VERSION } from './migrations'

const T1 = '2026-01-01T00:00:00.000Z'
const T2 = '2026-02-01T00:00:00.000Z'

const CUSTOM_CATEGORY = { id: 'c1', name: 'Pet', icon: '🐶', color: '#000', isDefault: false }
const OLD_MERCADO = {
  id: 'cat-mercado',
  name: 'Mercado',
  icon: '🛒',
  color: '#22c55e',
  isDefault: true,
}
const CUSTOM_STORE = { id: 's1', name: 'Mercadinho', isDefault: false }

function item(id: string, listId: string, order?: number) {
  return {
    id,
    listId,
    name: id,
    quantity: 1,
    priority: 'MEDIUM',
    isPurchased: false,
    createdAt: T1,
    updatedAt: T1,
    ...(order !== undefined && { order }),
  }
}

function record(id: string, storeId: string, price: number, recordedAt: string) {
  return { id, productKey: 'arroz', productName: 'Arroz', storeId, price, recordedAt }
}

function price(storeId: string, cents: number, updatedAt: string, productKey = 'arroz') {
  return { productKey, productName: productKey, storeId, price: cents, updatedAt }
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

/** State as saved by the first version of the app. */
function v0State() {
  return {
    lists: [{ id: 'l1', name: 'Feira', isCompleted: false, createdAt: T1, updatedAt: T1 }],
    items: [item('a', 'l1'), item('b', 'l2'), item('c', 'l1')],
    categories: [OLD_MERCADO, CUSTOM_CATEGORY],
    history: [],
  }
}

describe('migrateState', () => {
  it('v0 → v1: renames Mercado and adds the missing default categories', () => {
    const { categories } = migrateState(v0State(), 0)
    expect(categories[0]).toMatchObject({ id: 'cat-mercado', name: 'Mercearia', icon: '🥫' })
    expect(categories[1]).toEqual(CUSTOM_CATEGORY)
    expect(categories).toHaveLength(DEFAULT_CATEGORIES.length + 1)
  })

  it('v1 → v2: numbers items per list and keeps an existing order', () => {
    const state = { ...v0State(), items: [item('a', 'l1'), item('b', 'l2', 7), item('c', 'l1')] }
    expect(migrateState(state, 1).items.map((i) => i.order)).toEqual([0, 7, 1])
  })

  it('v2 → v3: creates stores and priceHistory', () => {
    const { stores, priceHistory } = migrateState(v0State(), 2)
    expect(stores).toEqual(DEFAULT_STORES)
    expect(priceHistory).toEqual([])
  })

  it('v3 → v4: adds only the missing default stores and keeps custom ones', () => {
    const state = { ...v0State(), stores: [DEFAULT_STORES[0], CUSTOM_STORE], priceHistory: [] }
    const { stores } = migrateState(state, 3)
    expect(stores.slice(0, 2)).toEqual([DEFAULT_STORES[0], CUSTOM_STORE])
    expect(stores).toHaveLength(DEFAULT_STORES.length + 1)
  })

  it('v4 → v5: seeds productPrices with the latest price of each product and store', () => {
    const state = {
      ...v0State(),
      stores: [],
      priceHistory: [
        record('r1', 's1', 900, T2),
        record('r2', 's1', 800, T1),
        record('r3', 's2', 700, T1),
      ],
    }
    expect(migrateState(state, 4).productPrices).toEqual([
      { productKey: 'arroz', productName: 'Arroz', storeId: 's1', price: 900, updatedAt: T2 },
      { productKey: 'arroz', productName: 'Arroz', storeId: 's2', price: 700, updatedAt: T1 },
    ])
  })

  it('v5 → v6: creates userTemplates without rebuilding productPrices', () => {
    const state = {
      ...v0State(),
      stores: [],
      priceHistory: [record('r1', 's1', 900, T2)],
      productPrices: [price('s1', 1500, T2)],
    }
    const migrated = migrateState(state, 5)
    expect(migrated.userTemplates).toEqual([])
    expect(migrated.productPrices).toEqual(state.productPrices)
  })

  it('v6 → v7: keeps only the most recent price of each product and store', () => {
    const state = {
      ...v0State(),
      productPrices: [
        price('s1', 1000, T1),
        price('s2', 1100, T1),
        price('s1', 2000, T2),
        price('s1', 500, T1, 'feijão'),
        price('s2', 900, T1), // same date: the first one is the entry the app was using
      ],
    }
    expect(migrateState(state, 6).productPrices).toEqual([
      price('s2', 1100, T1),
      price('s1', 2000, T2),
      price('s1', 500, T1, 'feijão'),
    ])
  })

  it('leaves data of the current version untouched', () => {
    const state = { ...migrateState(v0State(), 0), stores: [CUSTOM_STORE] }
    expect(migrateState(state, STORE_VERSION)).toEqual(state)
  })

  it.each([0, 1, 2, 3, 4, 5, 6])('never mutates its input (from v%i)', (version) => {
    const state = deepFreeze({
      ...v0State(),
      stores: [CUSTOM_STORE],
      priceHistory: [record('r1', 's1', 900, T2)],
      productPrices: [price('s1', 1000, T1), price('s1', 2000, T2)],
    })
    expect(() => migrateState(state, version)).not.toThrow()
  })
})

describe('persisted data of an existing user', () => {
  beforeEach(() => {
    resetAppStore()
  })
  afterEach(() => localStorage.clear())

  it('is upgraded from v0 when the app loads', async () => {
    localStorage.setItem('listafacil-storage', JSON.stringify({ state: v0State(), version: 0 }))
    await useAppStore.persist.rehydrate()

    const s = useAppStore.getState()
    expect(s.lists).toHaveLength(1)
    expect(s.items.map((i) => i.order)).toEqual([0, 0, 1])
    expect(s.categories[0].name).toBe('Mercearia')
    expect(s.stores).toEqual(DEFAULT_STORES)
    expect(JSON.parse(localStorage.getItem('listafacil-storage')!).version).toBe(STORE_VERSION)
  })

  it('loses duplicated prices, and nothing else, when coming from v6', async () => {
    const v6 = {
      ...migrateState(v0State(), 0),
      productPrices: [price('s1', 1000, T1), price('s1', 2000, T2)],
    }
    localStorage.setItem('listafacil-storage', JSON.stringify({ state: v6, version: 6 }))
    await useAppStore.persist.rehydrate()

    expect(useAppStore.getState()).toMatchObject({ ...v6, productPrices: [price('s1', 2000, T2)] })
    expect(useAppStore.getState().productPrices).toHaveLength(1)
  })
})
