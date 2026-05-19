'use client'
import { useState, useRef, useLayoutEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAppStore } from '@/store/use-app-store'
import { toast } from '@/hooks/use-toast'
import type { Item } from '@/types'

interface UseListActionsParams {
  listId: string
  listItems: Item[]
}

export function useListActions({ listId, listItems }: UseListActionsParams) {
  const router = useRouter()
  const storeUpdateItem = useAppStore((s) => s.updateItem)
  const storeDeleteItem = useAppStore((s) => s.deleteItem)
  const storeAddItem = useAppStore((s) => s.addItem)
  const storeCompleteList = useAppStore((s) => s.completeList)
  const storeDuplicateList = useAppStore((s) => s.duplicateList)
  const storeSaveListAsTemplate = useAppStore((s) => s.saveListAsTemplate)

  const savedScrollRef = useRef<number | null>(null)
  const deletedItemRef = useRef<Item | null>(null)
  const [pendingPurchaseItem, setPendingPurchaseItem] = useState<Item | null>(null)

  // Restore scroll position before browser paint after any action that triggers a reorder
  useLayoutEffect(() => {
    if (savedScrollRef.current === null) return
    document.querySelector('main')?.scrollTo({ top: savedScrollRef.current, behavior: 'instant' })
    savedScrollRef.current = null
  })

  function toggleItem(itemId: string, isPurchased: boolean) {
    if (isPurchased) {
      const item = listItems.find((i) => i.id === itemId)
      if (item && item.actualPrice === undefined) {
        setPendingPurchaseItem(item)
        return
      }
    }
    savedScrollRef.current = document.querySelector('main')?.scrollTop ?? null
    storeUpdateItem(itemId, { isPurchased })
  }

  function handleMarkPurchasedConfirm(
    itemId: string,
    actualPriceCents: number | undefined,
    notes?: string
  ) {
    setPendingPurchaseItem(null)
    savedScrollRef.current = document.querySelector('main')?.scrollTop ?? null
    storeUpdateItem(itemId, {
      isPurchased: true,
      ...(actualPriceCents !== undefined ? { actualPrice: actualPriceCents / 100 } : {}),
      ...(notes !== undefined ? { notes } : {}),
    })
  }

  function deleteItem(itemId: string) {
    const item = listItems.find((i) => i.id === itemId)
    savedScrollRef.current = document.querySelector('main')?.scrollTop ?? null
    storeDeleteItem(itemId)
    if (item) {
      deletedItemRef.current = item
      toast('Item removido', 'destructive', {
        label: 'Desfazer',
        onClick: () => {
          const it = deletedItemRef.current
          if (!it) return
          storeAddItem({
            listId: it.listId,
            name: it.name,
            quantity: it.quantity,
            unit: it.unit,
            estimatedPrice: it.estimatedPrice !== undefined ? it.estimatedPrice / 100 : undefined,
            categoryId: it.categoryId,
            storeId: it.storeId,
            priority: it.priority,
            notes: it.notes,
          })
          deletedItemRef.current = null
        },
      })
    }
  }

  function markAllAsPurchased() {
    const pending = listItems.filter((i) => !i.isPurchased)
    if (pending.length === 0) return
    for (const item of pending) {
      storeUpdateItem(item.id, { isPurchased: true })
    }
    toast(
      `${pending.length} ${pending.length === 1 ? 'item marcado' : 'itens marcados'} como comprado${pending.length === 1 ? '' : 's'}`,
      'success'
    )
  }

  function executeCompleteList() {
    storeCompleteList(listId)
    toast('Lista concluída e salva no histórico!', 'success')
  }

  function handleDuplicateList() {
    const newId = storeDuplicateList(listId)
    toast('Lista duplicada', 'success')
    router.push(`/dashboard/listas/${newId}`)
  }

  function handleSaveTemplate(name: string) {
    storeSaveListAsTemplate(listId, name.trim())
    toast('Template salvo!', 'success')
  }

  function handlePrint() {
    window.print()
  }

  function markSelectedAsPurchased(selectedItems: Set<string>, onDone: () => void) {
    const toMark = [...selectedItems].filter((id) => {
      const item = listItems.find((i) => i.id === id)
      return item && !item.isPurchased
    })
    for (const id of toMark) {
      storeUpdateItem(id, { isPurchased: true })
    }
    onDone()
    if (toMark.length > 0) {
      toast(
        `${toMark.length} ${toMark.length === 1 ? 'item marcado' : 'itens marcados'} como comprado${toMark.length === 1 ? '' : 's'}`,
        'success'
      )
    }
  }

  function deleteSelected(selectedItems: Set<string>, onDone: () => void) {
    const toDelete = [...selectedItems]
    for (const id of toDelete) {
      storeDeleteItem(id)
    }
    onDone()
    toast(
      `${toDelete.length} ${toDelete.length === 1 ? 'item excluído' : 'itens excluídos'}`,
      'destructive'
    )
  }

  return {
    pendingPurchaseItem,
    setPendingPurchaseItem,
    toggleItem,
    handleMarkPurchasedConfirm,
    deleteItem,
    markAllAsPurchased,
    executeCompleteList,
    handleDuplicateList,
    handleSaveTemplate,
    handlePrint,
    markSelectedAsPurchased,
    deleteSelected,
  }
}
