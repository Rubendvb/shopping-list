import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useListActions } from './use-list-actions'
import { toast, type ToastAction } from './use-toast'
import { useAppStore } from '@/store/use-app-store'
import { resetAppStore } from '@/test/reset-app-store'
import type { Item, List, ProductPrice } from '@/types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('./use-toast', () => ({ toast: vi.fn() }))

const T = '2026-05-01T12:00:00.000Z'

const LIST: List = { id: 'l1', name: 'Feira', isCompleted: false, createdAt: T, updatedAt: T }

const ARROZ: Item = {
  id: 'arroz',
  listId: 'l1',
  name: 'Arroz',
  quantity: 2,
  unit: 'KG',
  estimatedPrice: 1000,
  actualPrice: 1200,
  storeId: 'store-assai',
  priority: 'HIGH',
  isPurchased: true,
  order: 0,
  createdAt: T,
  updatedAt: T,
}
const FEIJAO: Item = { ...ARROZ, id: 'feijao', name: 'Feijão', order: 1, isPurchased: false }
const CAFE: Item = { ...ARROZ, id: 'cafe', name: 'Café', order: 2 }

const PRICE: ProductPrice = {
  productKey: 'arroz',
  productName: 'Arroz',
  storeId: 'store-assai',
  price: 1200,
  updatedAt: T,
}

function setup() {
  return renderHook(() => {
    const listItems = useAppStore((s) => s.items)
    return useListActions({ listId: 'l1', listItems })
  })
}

/** "Desfazer" actions of the toasts shown so far, oldest first. */
function undoActions(): ToastAction[] {
  return vi.mocked(toast).mock.calls.flatMap(([, , action]) => (action ? [action] : []))
}

const byId = (id: string) => useAppStore.getState().items.find((i) => i.id === id)

beforeEach(() => {
  vi.mocked(toast).mockClear()
  resetAppStore({ lists: [LIST], items: [ARROZ, FEIJAO, CAFE], productPrices: [PRICE] })
})

describe('desfazer exclusão', () => {
  it('restaura o item original exato', () => {
    const { result } = setup()
    act(() => result.current.deleteItem('arroz'))
    expect(byId('arroz')).toBeUndefined()

    act(() => undoActions()[0].onClick())

    expect(byId('arroz')).toEqual(ARROZ)
  })

  it('não regrava preços no comparador nem no histórico', () => {
    const { result } = setup()
    act(() => result.current.deleteItem('arroz'))
    act(() => undoActions()[0].onClick())

    expect(useAppStore.getState().productPrices).toEqual([PRICE])
    expect(useAppStore.getState().priceHistory).toEqual([])
  })

  it('cada toast restaura o seu próprio item após duas exclusões', () => {
    const { result } = setup()
    act(() => result.current.deleteItem('arroz'))
    act(() => result.current.deleteItem('feijao'))
    const [undoArroz, undoFeijao] = undoActions()

    act(() => undoArroz.onClick())
    expect(byId('arroz')).toEqual(ARROZ)
    expect(byId('feijao')).toBeUndefined()

    act(() => undoFeijao.onClick())
    expect(byId('feijao')).toEqual(FEIJAO)
  })

  it('acionar duas vezes não duplica o item', () => {
    const { result } = setup()
    act(() => result.current.deleteItem('arroz'))
    act(() => undoActions()[0].onClick())
    act(() => undoActions()[0].onClick())
    expect(useAppStore.getState().items).toHaveLength(3)
  })

  it('não cria nome duplicado se o item foi readicionado antes de desfazer', () => {
    const { result } = setup()
    act(() => result.current.deleteItem('arroz'))
    act(() => {
      useAppStore.getState().addItem({ listId: 'l1', name: 'arroz' })
    })

    act(() => undoActions()[0].onClick())

    expect(byId('arroz')).toBeUndefined()
    expect(toast).toHaveBeenLastCalledWith('Não foi possível restaurar o item', 'destructive')
  })

  it('não recria item de uma lista que já foi excluída', () => {
    const { result } = setup()
    act(() => result.current.deleteItem('arroz'))
    act(() => useAppStore.getState().deleteList('l1'))
    act(() => undoActions()[0].onClick())
    expect(useAppStore.getState().items).toEqual([])
  })
})
