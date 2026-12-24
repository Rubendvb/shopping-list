import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPeriodCutoff, useStatistics, type Period } from './use-statistics'
import { resetAppStore } from '@/test/reset-app-store'
import type { ItemSummary, PriceRecord, PurchaseHistory } from '@/types'

const NOW = '2026-06-15T12:00:00.000Z'

function entry(completedAt: string, totalActual: number, items: ItemSummary[] = []) {
  return {
    id: completedAt,
    listId: 'l1',
    listName: 'Feira',
    totalEstimated: 0,
    totalActual,
    itemCount: items.length,
    itemsSummary: items,
    completedAt,
  } satisfies PurchaseHistory
}

function bought(name: string, actualPrice: number, extra: Partial<ItemSummary> = {}): ItemSummary {
  return { name, quantity: 1, actualPrice, isPurchased: true, ...extra }
}

function record(price: number, recordedAt: string): PriceRecord {
  return {
    id: `${price}`,
    productKey: 'arroz',
    productName: 'Arroz',
    storeId: 's1',
    price,
    recordedAt,
  }
}

const statistics = (period: Period) => renderHook(() => useStatistics(period)).result.current

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] })
  resetAppStore()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('useStatistics', () => {
  it('returns zeros without history', () => {
    expect(statistics('all')).toMatchObject({
      hasData: false,
      totalSpent: 0,
      avgPerList: 0,
      listsCompleted: 0,
      categoryStats: [],
      topItems: [],
      monthlyData: [],
      maxMonthly: 1,
      totalSavings: 0,
    })
  })

  it.each<[Period, number]>([
    ['last-month', 1],
    ['last-3-months', 2],
    ['last-6-months', 4],
    ['this-year', 4],
    ['all', 5],
  ])('%s covers %i of the purchases', (period, count) => {
    resetAppStore({
      history: [
        entry('2026-06-10T12:00:00.000Z', 100),
        entry('2026-04-15T12:00:00.000Z', 100),
        entry('2026-02-15T12:00:00.000Z', 100),
        entry('2026-01-15T12:00:00.000Z', 100),
        entry('2025-06-15T12:00:00.000Z', 100),
      ],
    })
    expect(statistics(period)).toMatchObject({
      listsCompleted: count,
      totalSpent: count * 100,
      hasData: true,
    })
  })

  it('still has data when the period is empty', () => {
    resetAppStore({ history: [entry('2025-01-15T12:00:00.000Z', 100)] })
    expect(statistics('last-month')).toMatchObject({ hasData: true, listsCompleted: 0 })
  })

  it('rounds the average per list to whole cents', () => {
    resetAppStore({
      history: [entry(NOW, 100), entry(NOW, 100), entry(NOW, 101)],
    })
    expect(statistics('all').avgPerList).toBe(100)
  })

  it('groups purchased items by category and by name', () => {
    resetAppStore({
      history: [
        entry(NOW, 0, [
          bought('Arroz', 1000, { quantity: 2, category: 'Mercearia' }),
          bought('Pão', 0, { actualPrice: undefined, estimatedPrice: 500 }),
          bought('Queijo', 9000, { isPurchased: false, category: 'Frios' }),
        ]),
        entry(NOW, 0, [bought('arroz', 1200, { category: 'Mercearia' })]),
      ],
    })
    const stats = statistics('all')
    expect(stats.categoryStats).toEqual([
      { name: 'Mercearia', total: 3200 },
      { name: 'Outros', total: 500 },
    ])
    expect(stats.maxCategory).toBe(3200)
    expect(stats.topItems).toEqual([
      { name: 'Arroz', count: 3, category: 'Mercearia' },
      { name: 'Pão', count: 1 },
    ])
  })

  it('fills the months without purchases inside the period', () => {
    resetAppStore({
      history: [entry('2026-06-10T12:00:00.000Z', 300), entry('2026-04-15T12:00:00.000Z', 700)],
    })
    const stats = statistics('last-3-months')
    expect(stats.monthlyData.map((m) => m.total)).toEqual([0, 700, 0, 300])
    expect(stats.maxMonthly).toBe(700)
  })

  // completedAt is stored in UTC: at 23:30 in Brazil it already carries the next day's date
  it.each(['America/Sao_Paulo', 'UTC', 'Asia/Tokyo'])(
    'counts a purchase in the month of the local date (%s)',
    (timeZone) => {
      vi.stubEnv('TZ', timeZone)
      resetAppStore({
        history: [
          entry(new Date(2026, 4, 31, 23, 30).toISOString(), 300),
          entry(new Date(2026, 5, 1, 0, 30).toISOString(), 700),
        ],
      })
      const expected = [
        { month: '2026-05', total: 300 },
        { month: '2026-06', total: 700 },
      ]
      expect(statistics('all').monthlyData).toEqual(expected)
      expect(statistics('last-month').monthlyData).toEqual(expected)
    }
  )

  it('measures what was paid above the cheapest price known at purchase time', () => {
    resetAppStore({
      priceHistory: [
        record(800, '2026-06-01T12:00:00.000Z'),
        record(900, '2026-05-01T12:00:00.000Z'),
        record(100, '2026-06-14T12:00:00.000Z'), // after the purchase: ignored
      ],
      history: [entry('2026-06-10T12:00:00.000Z', 0, [bought('Arroz', 1000, { quantity: 2 })])],
    })
    expect(statistics('all').totalSavings).toBe(400)
  })
})

describe('getPeriodCutoff', () => {
  it('has no limit for "all" and starts on January 1st for "this-year"', () => {
    expect(getPeriodCutoff('all')).toBeNull()
    expect(getPeriodCutoff('this-year')).toEqual(new Date(2026, 0, 1))
  })
})
