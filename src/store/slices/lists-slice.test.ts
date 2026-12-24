import { beforeEach, describe, expect, it } from 'vitest'
import { resetAppStore } from '@/test/reset-app-store'

let store: ReturnType<typeof resetAppStore>
let listId: string

const state = () => store.getState()
const listById = (id: string) => state().lists.find((l) => l.id === id)
const itemsOf = (id: string) => state().items.filter((i) => i.listId === id)

beforeEach(() => {
  store = resetAppStore()
  listId = state().addList({ name: 'Feira', description: 'Semanal', budget: 150.55 })
  state().addItem({
    listId,
    name: 'Arroz',
    quantity: 2,
    unit: 'KG',
    estimatedPrice: 10,
    categoryId: 'cat-mercado',
    storeId: 'store-assai',
    priority: 'HIGH',
  })
  state().addItem({ listId, name: 'Pão', estimatedPrice: 5 })
  state().updateItem(itemsOf(listId)[0].id, { isPurchased: true, actualPrice: 12.5 })
})

describe('addList', () => {
  it('stores the budget in cents and puts the newest list first', () => {
    expect(listById(listId)).toMatchObject({ budget: 15055, isCompleted: false })
    const newer = state().addList({ name: 'Nova' })
    expect(state().lists.map((l) => l.id)).toEqual([newer, listId])
  })
})

describe('updateList', () => {
  it('converts the budget to cents', () => {
    state().updateList(listId, { budget: 19.99 })
    expect(listById(listId)?.budget).toBe(1999)
  })

  it('keeps the budget when it is absent and clears it when null', () => {
    state().updateList(listId, { name: 'Outra' })
    expect(listById(listId)).toMatchObject({ name: 'Outra', budget: 15055 })
    state().updateList(listId, { budget: null })
    expect(listById(listId)?.budget).toBeUndefined()
  })
})

describe('deleteList', () => {
  it('removes its items and history, and nothing from other lists', () => {
    const other = state().addList({ name: 'Outra' })
    state().addItem({ listId: other, name: 'Sal' })
    state().completeList(other)
    state().completeList(listId)

    state().deleteList(listId)

    expect(state().lists.map((l) => l.id)).toEqual([other])
    expect(state().items.map((i) => i.name)).toEqual(['Sal'])
    expect(state().history.map((h) => h.listId)).toEqual([other])
    expect(state().productPrices).toHaveLength(1)
  })
})

describe('completeList', () => {
  it('snapshots the items and totals in cents', () => {
    state().completeList(listId)

    expect(listById(listId)?.isCompleted).toBe(true)
    expect(state().history).toHaveLength(1)
    expect(state().history[0]).toMatchObject({
      listId,
      listName: 'Feira',
      totalEstimated: 2500, // 2 × 10,00 + 5,00
      totalActual: 2500, // only the purchased item: 2 × 12,50
      itemCount: 2,
    })
    expect(state().history[0].itemsSummary[0]).toMatchObject({
      name: 'Arroz',
      actualPrice: 1250,
      isPurchased: true,
      category: 'Mercearia',
      storeId: 'store-assai',
    })
  })

  it('ignores an unknown list', () => {
    state().completeList('nope')
    expect(state().history).toEqual([])
  })
})

describe('duplicateList', () => {
  it('copies the items as pending, with new ids and no actual price', () => {
    state().completeList(listId)
    const copyId = state().duplicateList(listId)

    expect(listById(copyId)).toMatchObject({ name: 'Feira (cópia)', isCompleted: false })
    const [original] = itemsOf(listId)
    const [copy] = itemsOf(copyId)
    expect(itemsOf(copyId)).toHaveLength(2)
    expect(copy).toMatchObject({ name: 'Arroz', isPurchased: false, estimatedPrice: 1000 })
    expect(copy.actualPrice).toBeUndefined()
    expect(copy.id).not.toBe(original.id)
    expect(original).toMatchObject({ isPurchased: true, actualPrice: 1250 })
  })

  it('drops the estimated prices when asked to', () => {
    const copyId = state().duplicateList(listId, true)
    expect(itemsOf(copyId).every((i) => i.estimatedPrice === undefined)).toBe(true)
  })
})

describe('deleteHistory', () => {
  it('removes only the given entry and keeps the list', () => {
    state().completeList(listId)
    state().completeList(listId)
    const [last, first] = state().history
    state().deleteHistory(last.id)
    expect(state().history).toEqual([first])
    expect(listById(listId)).toBeDefined()
  })
})

describe('user templates', () => {
  it('saves the items of a list without prices or purchase state', () => {
    state().saveListAsTemplate(listId, 'Mensal')
    expect(state().userTemplates).toHaveLength(1)
    const [template] = state().userTemplates
    expect(template).toMatchObject({ name: 'Mensal', description: 'Semanal' })
    expect(template.items[0]).toEqual({
      name: 'Arroz',
      quantity: 2,
      unit: 'KG',
      categoryId: 'cat-mercado',
      priority: 'HIGH',
    })
  })

  it('deletes only the given template', () => {
    state().saveListAsTemplate(listId, 'A')
    state().saveListAsTemplate(listId, 'B')
    state().deleteUserTemplate(state().userTemplates[0].id)
    expect(state().userTemplates.map((t) => t.name)).toEqual(['A'])
  })
})
