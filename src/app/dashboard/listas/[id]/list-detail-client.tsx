'use client'
import { useState, useMemo, useRef, useLayoutEffect, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { notFound } from 'next/navigation'
import { useShallow } from 'zustand/react/shallow'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  arrayMove,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import {
  ArrowLeft,
  Pencil,
  Copy,
  Share2,
  MoreVertical,
  CheckCircle2,
  Search,
  SlidersHorizontal,
  ShoppingCart,
  X,
  ListChecks,
  Trash2,
  LayoutTemplate,
  Printer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatCurrency, calcEstimated, calcActual } from '@/lib/utils'
import { getPriceAlert } from '@/lib/price-alert'
import { normalizeUnit, unitAbbr } from '@/lib/units'
import { useAppStore } from '@/store/use-app-store'
import { useMounted } from '@/hooks/use-mounted'
import { toast } from '@/hooks/use-toast'
import { useListFilters } from '@/hooks/use-list-filters'
import type { SortMode, StatusFilter } from '@/hooks/use-list-filters'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import type { Item } from '@/types'
import { BudgetCard } from './components/budget-card'
import { SortableItemCard, priorityOrder } from './components/item-card'
import { EditItemDialog } from './components/edit-item-dialog'
import { EditListDialog } from './components/edit-list-dialog'
import { AddItemForm } from './components/add-item-form'
import { MarkPurchasedDialog } from './components/mark-purchased-dialog'

export function ListDetailClient({ listId }: { listId: string }) {
  const router = useRouter()
  const mounted = useMounted()

  const list = useAppStore((s) => s.lists.find((l) => l.id === listId))
  const listItems = useAppStore(useShallow((s) => s.items.filter((i) => i.listId === listId)))
  const categories = useAppStore((s) => s.categories)
  const stores = useAppStore((s) => s.stores)

  // Scope subscription to only product keys present in this list
  const listProductKeys = useMemo(
    () => new Set(listItems.map((i) => i.name.toLowerCase().trim())),
    [listItems]
  )
  const productPrices = useAppStore(
    useShallow((s) => s.productPrices.filter((p) => listProductKeys.has(p.productKey)))
  )
  const storeUpdateItem = useAppStore((s) => s.updateItem)
  const storeDeleteItem = useAppStore((s) => s.deleteItem)
  const storeAddItem = useAppStore((s) => s.addItem)
  const storeCompleteList = useAppStore((s) => s.completeList)
  const storeDuplicateList = useAppStore((s) => s.duplicateList)
  const storeReorderItems = useAppStore((s) => s.reorderItems)
  const storeSaveListAsTemplate = useAppStore((s) => s.saveListAsTemplate)

  const savedScrollRef = useRef<number | null>(null)
  const deletedItemRef = useRef<Item | null>(null)

  // Restore scroll position after item reorder caused by toggle (runs before browser paint)
  useLayoutEffect(() => {
    if (savedScrollRef.current === null) return
    document.querySelector('main')?.scrollTo({ top: savedScrollRef.current, behavior: 'instant' })
    savedScrollRef.current = null
  })

  const [search, setSearch] = useState(() => {
    if (typeof window === 'undefined') return ''
    try {
      const s = sessionStorage.getItem(`listafacil:list-filters:${listId}`)
      return s ? (JSON.parse(s) as Record<string, string>).search ?? '' : ''
    } catch { return '' }
  })
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [filterCategory, setFilterCategory] = useState(() => {
    if (typeof window === 'undefined') return 'all'
    try {
      const s = sessionStorage.getItem(`listafacil:list-filters:${listId}`)
      return s ? (JSON.parse(s) as Record<string, string>).filterCategory ?? 'all' : 'all'
    } catch { return 'all' }
  })
  const [filterStatus, setFilterStatus] = useState<StatusFilter>(() => {
    if (typeof window === 'undefined') return 'all'
    try {
      const s = sessionStorage.getItem(`listafacil:list-filters:${listId}`)
      return s ? ((JSON.parse(s) as Record<string, string>).filterStatus ?? 'all') as StatusFilter : 'all'
    } catch { return 'all' }
  })
  const [sortBy, setSortBy] = useState<SortMode>(() => {
    if (typeof window === 'undefined') return 'priority'
    try {
      const s = sessionStorage.getItem(`listafacil:list-filters:${listId}`)
      return s ? ((JSON.parse(s) as Record<string, string>).sortBy ?? 'priority') as SortMode : 'priority'
    } catch { return 'priority' }
  })

  useEffect(() => {
    sessionStorage.setItem(
      `listafacil:list-filters:${listId}`,
      JSON.stringify({ search, filterCategory, filterStatus, sortBy })
    )
  }, [search, filterCategory, filterStatus, sortBy, listId])

  // MC1 — lazy initializer reads sessionStorage on first client render; safe because the
  // component returns a skeleton until mounted, so no SSR/hydration mismatch occurs.
  const [shoppingMode, setShoppingMode] = useState(
    () => typeof window !== 'undefined' && sessionStorage.getItem(`shopping-mode-${listId}`) === 'true'
  )
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set())
  const [confirmBatchDeleteOpen, setConfirmBatchDeleteOpen] = useState(false)
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false)
  const [editListOpen, setEditListOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<Item | null>(null)
  const [pendingPurchaseItem, setPendingPurchaseItem] = useState<Item | null>(null)
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false)
  const [templateName, setTemplateName] = useState('')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const { filtered, storeGroups } = useListFilters({
    items: listItems,
    categories,
    stores,
    search,
    filterCategory,
    filterStatus,
    sortBy,
  })

  // Compute price status per item using global productPrices table
  const priceStatusMap = useMemo(() => {
    const map = new Map<string, { status: 'best' | 'tie' | 'above'; betterStoreNames?: string[]; savings?: number }>()
    for (const item of listItems) {
      if (!item.estimatedPrice || !item.storeId) continue
      const alert = getPriceAlert(item.name, item.estimatedPrice, item.storeId, productPrices, stores)
      if (!alert) continue
      if (alert.status === 'best' || alert.status === 'tie') {
        map.set(item.id, { status: alert.status })
      } else {
        map.set(item.id, { status: 'above', betterStoreNames: alert.betterStoreNames, savings: alert.savings })
      }
    }
    return map
  }, [listItems, productPrices, stores])

  if (!mounted) return (
    <div className="space-y-6 pb-6">
      <div className="flex items-start gap-3">
        <Skeleton className="h-9 w-9 shrink-0 rounded-md" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
        <Skeleton className="h-9 w-24 rounded-md" />
      </div>
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-20" />
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
        </CardContent>
      </Card>
      <div className="flex gap-2">
        <Skeleton className="h-9 flex-1 rounded-md" />
        <Skeleton className="h-9 w-40 rounded-md" />
        <Skeleton className="h-9 w-36 rounded-md" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-3 flex items-center gap-3">
              <Skeleton className="h-5 w-5 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-4 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
  if (!list) notFound()

  const estimated = calcEstimated(listItems)
  const actual = calcActual(listItems)
  const purchased = listItems.filter((i) => i.isPurchased).length
  const progress = listItems.length > 0 ? (purchased / listItems.length) * 100 : 0

  function toggleItem(itemId: string, isPurchased: boolean) {
    // When marking as purchased, prompt for actual price if none is set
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

  function handleMarkPurchasedConfirm(itemId: string, actualPriceCents: number | undefined, notes?: string) {
    setPendingPurchaseItem(null)
    savedScrollRef.current = document.querySelector('main')?.scrollTop ?? null
    storeUpdateItem(itemId, {
      isPurchased: true,
      ...(actualPriceCents !== undefined ? { actualPrice: actualPriceCents / 100 } : {}),
      ...(notes !== undefined ? { notes } : {}),
    })
  }

  function handlePrint() {
    window.print()
  }

  // F2 — undo delete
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

  // MC1 — persist shopping mode to sessionStorage
  function toggleShoppingMode() {
    setShoppingMode((v) => {
      const next = !v
      sessionStorage.setItem(`shopping-mode-${listId}`, String(next))
      if (next) {
        setSelectionMode(false)
        setSelectedItems(new Set())
      }
      return next
    })
  }

  // L3 — mark all pending as purchased
  function markAllAsPurchased() {
    const pending = listItems.filter((i) => !i.isPurchased)
    if (pending.length === 0) return
    for (const item of pending) {
      storeUpdateItem(item.id, { isPurchased: true })
    }
    toast(`${pending.length} ${pending.length === 1 ? 'item marcado' : 'itens marcados'} como comprado${pending.length === 1 ? '' : 's'}`, 'success')
  }

  // F1 — batch selection helpers
  function exitSelectionMode() {
    setSelectionMode(false)
    setSelectedItems(new Set())
  }

  function toggleSelection(itemId: string) {
    setSelectedItems((prev) => {
      const next = new Set(prev)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    })
  }

  function selectAll() {
    const pendingFiltered = filtered.filter((i) => !i.isPurchased)
    const allSelected =
      pendingFiltered.length > 0 && pendingFiltered.every((i) => selectedItems.has(i.id))
    setSelectedItems(allSelected ? new Set() : new Set(pendingFiltered.map((i) => i.id)))
  }

  function markSelectedAsPurchased() {
    const toMark = [...selectedItems].filter((id) => {
      const item = listItems.find((i) => i.id === id)
      return item && !item.isPurchased
    })
    for (const id of toMark) {
      storeUpdateItem(id, { isPurchased: true })
    }
    exitSelectionMode()
    if (toMark.length > 0) {
      toast(`${toMark.length} ${toMark.length === 1 ? 'item marcado' : 'itens marcados'} como comprado${toMark.length === 1 ? '' : 's'}`, 'success')
    }
  }

  function deleteSelected() {
    const toDelete = [...selectedItems]
    for (const id of toDelete) {
      storeDeleteItem(id)
    }
    exitSelectionMode()
    toast(`${toDelete.length} ${toDelete.length === 1 ? 'item excluído' : 'itens excluídos'}`, 'destructive')
  }

  // F4 — save list as template
  function handleSaveTemplate() {
    storeSaveListAsTemplate(listId, templateName.trim())
    setSaveTemplateOpen(false)
    setTemplateName('')
    toast('Template salvo!', 'success')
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

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const filtersActive = search || filterCategory !== 'all' || filterStatus !== 'all'
    if (filtersActive) {
      toast('Desative os filtros para reordenar os itens', 'destructive')
      return
    }

    const oldIndex = filtered.findIndex((i) => i.id === active.id)
    const newIndex = filtered.findIndex((i) => i.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    const newFiltered = arrayMove(filtered, oldIndex, newIndex)

    const allSorted = [...listItems].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))
    const filteredIdSet = new Set(filtered.map((i) => i.id))
    const positions = allSorted.reduce<number[]>((acc, item, idx) => {
      if (filteredIdSet.has(item.id)) acc.push(idx)
      return acc
    }, [])

    const newAll = [...allSorted]
    positions.forEach((pos, i) => {
      newAll[pos] = newFiltered[i]
    })

    storeReorderItems(listId, newAll.map((i) => i.id))
  }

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

  return (
    <div className={`space-y-6 ${(shoppingMode || list.isCompleted) && !selectionMode ? 'pb-6' : 'pb-24 md:pb-6'}`}>
      {/* Header */}
      <div className="flex items-start gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.push('/dashboard/listas')} className="print:hidden">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold truncate">{list.name}</h1>
            {list.isCompleted && <Badge variant="success">Concluída</Badge>}
          </div>
          {list.description && (
            <p className="text-[var(--muted-foreground)] text-sm mt-1">{list.description}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 print:hidden">
          {!list.isCompleted && (
            <Button
              variant={shoppingMode ? 'default' : 'outline'}
              size="sm"
              onClick={toggleShoppingMode}
              aria-label="Modo de compras"
              aria-pressed={shoppingMode}
            >
              <ShoppingCart className="h-4 w-4" />
              <span className="hidden sm:inline">{shoppingMode ? 'Sair' : 'Compras'}</span>
            </Button>
          )}

          {!shoppingMode && (
            <>
              <div className="hidden md:flex items-center gap-1.5">
                {!list.isCompleted && (
                  <Button variant="ghost" size="icon" onClick={() => setEditListOpen(true)} aria-label="Editar lista">
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
                <Button variant="ghost" size="icon" onClick={handleDuplicateList} aria-label="Duplicar lista">
                  <Copy className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={shareList} aria-label="Compartilhar lista">
                  <Share2 className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={handlePrint} aria-label="Imprimir lista">
                  <Printer className="h-4 w-4" />
                </Button>
                {!list.isCompleted && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => { setTemplateName(list.name); setSaveTemplateOpen(true) }}
                    aria-label="Salvar como template"
                  >
                    <LayoutTemplate className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="md:hidden" aria-label="Mais opções">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {!list.isCompleted && (
                    <DropdownMenuItem onClick={() => setEditListOpen(true)}>
                      <Pencil className="h-4 w-4" />
                      Editar lista
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={handleDuplicateList}>
                    <Copy className="h-4 w-4" />
                    Duplicar lista
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={shareList}>
                    <Share2 className="h-4 w-4" />
                    Compartilhar
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handlePrint}>
                    <Printer className="h-4 w-4" />
                    Imprimir
                  </DropdownMenuItem>
                  {!list.isCompleted && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => { setTemplateName(list.name); setSaveTemplateOpen(true) }}>
                        <LayoutTemplate className="h-4 w-4" />
                        Salvar como template
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}

          {!list.isCompleted && !shoppingMode && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmCompleteOpen(true)}
              aria-label="Concluir lista"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span className="hidden sm:inline">Concluir</span>
            </Button>
          )}
        </div>
      </div>

      {/* Shopping mode progress bar */}
      {shoppingMode && (
        <div className="space-y-2 print:hidden">
          <div className="flex justify-between text-sm text-[var(--muted-foreground)]">
            <span>{purchased}/{listItems.length} itens</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} />
          {listItems.some((i) => !i.isPurchased) && (
            <Button variant="outline" size="sm" className="w-full" onClick={markAllAsPurchased}>
              <CheckCircle2 className="h-4 w-4" />
              Marcar todos como comprado
            </Button>
          )}
        </div>
      )}

      {/* Budget card */}
      {!shoppingMode && (
        <div className="print:hidden">
          <BudgetCard
            list={list}
            estimated={estimated}
            actual={actual}
            purchased={purchased}
            total={listItems.length}
            progress={progress}
          />
        </div>
      )}

      {/* Print-only summary */}
      <div className="hidden print:flex justify-between text-sm border-b border-[var(--border)] pb-2">
        <span>{purchased}/{listItems.length} itens comprados</span>
        {actual > 0 && <span className="font-medium">Total pago: {formatCurrency(Math.round(actual))}</span>}
        {actual === 0 && estimated > 0 && <span className="font-medium">Estimado: {formatCurrency(Math.round(estimated))}</span>}
      </div>

      {/* Filters */}
      {!shoppingMode && (
        <div className="flex flex-wrap gap-2 items-center print:hidden">
          <div className="relative flex-1 min-w-40">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--muted-foreground)] pointer-events-none" />
            <Input
              ref={searchInputRef}
              className={search ? 'pl-8 pr-8' : 'pl-8'}
              placeholder="Buscar item..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                onClick={() => { setSearch(''); searchInputRef.current?.focus() }}
                aria-label="Limpar busca"
                className="absolute right-0 top-0 h-full px-2.5 flex items-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select value={filterCategory} onValueChange={setFilterCategory}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Categoria" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas categorias</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v as StatusFilter)}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="pending">Pendentes</SelectItem>
              <SelectItem value="purchased">Comprados</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortMode)}>
            <SelectTrigger className="w-36">
              <SlidersHorizontal className="h-3 w-3 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="priority">Prioridade</SelectItem>
              <SelectItem value="name">Nome</SelectItem>
              <SelectItem value="category">Categoria</SelectItem>
              <SelectItem value="store">Por loja</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
            </SelectContent>
          </Select>
          {!list.isCompleted && (
            <Button
              variant={selectionMode ? 'default' : 'outline'}
              size="sm"
              onClick={() => (selectionMode ? exitSelectionMode() : setSelectionMode(true))}
              aria-label="Modo de seleção"
              aria-pressed={selectionMode}
            >
              <ListChecks className="h-4 w-4" />
              <span className="hidden sm:inline">{selectionMode ? 'Cancelar' : 'Selecionar'}</span>
            </Button>
          )}
        </div>
      )}

      {/* Items list */}
      <div className="space-y-2">
        {filtered.length === 0 && (
          <div className="text-center py-12 text-[var(--muted-foreground)]">
            {listItems.length === 0
              ? 'Adicione o primeiro item à lista'
              : 'Nenhum item encontrado'}
          </div>
        )}

        {storeGroups ? (
          <div className="space-y-5">
            {storeGroups.map(([gStoreId, groupItems]) => {
              const store = stores.find((s) => s.id === gStoreId)
              return (
                <div key={gStoreId ?? 'no-store'} className="space-y-2">
                  <div className="flex items-center gap-2 pb-1 border-b border-[var(--border)]">
                    <span className="text-base">{store?.icon ?? '🏪'}</span>
                    <span className="text-sm font-semibold">
                      {store?.name ?? 'Sem loja'}
                    </span>
                    <Badge variant="secondary" className="text-xs ml-auto">
                      {groupItems.length} ite{groupItems.length === 1 ? 'm' : 'ns'}
                    </Badge>
                  </div>
                  {groupItems.map((item) => {
                    const ps = priceStatusMap.get(item.id)
                    return (
                      <SortableItemCard
                        key={item.id}
                        item={item}
                        isDraggable={false}
                        shoppingMode={shoppingMode}
                        isCompleted={!!list.isCompleted}
                        selectionMode={selectionMode}
                        isSelected={selectedItems.has(item.id)}
                        categories={categories}
                        stores={stores}
                        priceStatus={ps?.status}
                        betterStoreNames={ps?.betterStoreNames}
                        savings={ps?.savings}
                        onToggle={toggleItem}
                        onEdit={setEditingItem}
                        onDelete={deleteItem}
                        onSelect={toggleSelection}
                      />
                    )
                  })}
                </div>
              )
            })}
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={filtered.map((i) => i.id)} strategy={verticalListSortingStrategy}>
              {filtered.map((item) => {
                const ps = priceStatusMap.get(item.id)
                return (
                  <SortableItemCard
                    key={item.id}
                    item={item}
                    isDraggable={sortBy === 'manual' && !shoppingMode && !list.isCompleted && !selectionMode}
                    shoppingMode={shoppingMode}
                    isCompleted={!!list.isCompleted}
                    selectionMode={selectionMode}
                    isSelected={selectedItems.has(item.id)}
                    categories={categories}
                    stores={stores}
                    priceStatus={ps?.status}
                    betterStoreNames={ps?.betterStoreNames}
                    savings={ps?.savings}
                    onToggle={toggleItem}
                    onEdit={setEditingItem}
                    onDelete={deleteItem}
                    onSelect={toggleSelection}
                  />
                )
              })}
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* Mobile spacer */}
      {!list.isCompleted && !shoppingMode && !selectionMode && (
        <div className="h-24 md:hidden print:hidden" aria-hidden="true" />
      )}

      {/* Add item form — hidden in selection mode to avoid FAB overlap */}
      {!list.isCompleted && !shoppingMode && !selectionMode && (
        <div className="print:hidden">
          <AddItemForm listId={listId} categories={categories} stores={stores} />
        </div>
      )}

      {/* Mark as purchased dialog — prompts for actual price when none is set */}
      <MarkPurchasedDialog
        item={pendingPurchaseItem}
        onConfirm={handleMarkPurchasedConfirm}
        onCancel={() => setPendingPurchaseItem(null)}
      />

      {/* Edit item dialog */}
      <EditItemDialog
        item={editingItem}
        categories={categories}
        stores={stores}
        onClose={() => setEditingItem(null)}
      />

      {/* Edit list dialog */}
      <EditListDialog
        list={list}
        open={editListOpen}
        onOpenChange={setEditListOpen}
      />

      {/* Complete list confirmation */}
      <ConfirmDialog
        open={confirmCompleteOpen}
        onOpenChange={setConfirmCompleteOpen}
        title="Concluir lista"
        description={
          purchased === 0
            ? 'Nenhum item foi marcado como comprado. Deseja concluir mesmo assim?'
            : 'A lista será salva no histórico e não poderá mais ser editada.'
        }
        confirmLabel="Concluir"
        variant={purchased === 0 ? 'destructive' : 'default'}
        onConfirm={executeCompleteList}
      />

      {/* F1 — batch delete confirmation */}
      <ConfirmDialog
        open={confirmBatchDeleteOpen}
        onOpenChange={setConfirmBatchDeleteOpen}
        title="Excluir itens selecionados"
        description={`${selectedItems.size} ${selectedItems.size === 1 ? 'item será excluído' : 'itens serão excluídos'} permanentemente. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={deleteSelected}
      />

      {/* F4 — save as template dialog */}
      <Dialog open={saveTemplateOpen} onOpenChange={setSaveTemplateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Salvar como template</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label>Nome do template</Label>
              <Input
                placeholder="Ex: Mercado semanal"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveTemplate()}
                autoFocus
              />
            </div>
            <Button
              className="w-full"
              onClick={handleSaveTemplate}
              disabled={!templateName.trim()}
            >
              Salvar template
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* F1 — floating batch action bar (portalled to body to escape overflow:hidden parent) */}
      {selectionMode && !shoppingMode && !list.isCompleted && mounted && createPortal(
        <div className="fixed bottom-0 left-0 right-0 md:left-64 z-50 bg-[var(--background)] border-t border-[var(--border)] shadow-lg">
          <div className="px-4 py-3 flex items-center gap-2">
            <span className="text-sm text-[var(--muted-foreground)] flex-1">
              {selectedItems.size} selecionado{selectedItems.size !== 1 ? 's' : ''}
            </span>
            <Button variant="ghost" size="sm" onClick={selectAll}>
              {filtered.filter((i) => !i.isPurchased).length > 0 &&
              filtered.filter((i) => !i.isPurchased).every((i) => selectedItems.has(i.id))
                ? 'Desmarcar'
                : 'Todos'}
            </Button>
            <Button size="sm" onClick={markSelectedAsPurchased} disabled={selectedItems.size === 0}>
              <CheckCircle2 className="h-4 w-4" />
              <span className="hidden sm:inline">Marcar</span>
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setConfirmBatchDeleteOpen(true)} disabled={selectedItems.size === 0}>
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Excluir</span>
            </Button>
            <Button variant="outline" size="icon" onClick={exitSelectionMode} aria-label="Cancelar seleção">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
