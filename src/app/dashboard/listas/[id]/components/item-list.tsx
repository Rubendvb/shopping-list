'use client'
import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { GripVertical } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { SortableItemCard } from './item-card'
import type { Item, Category, Store, ProductPrice } from '@/types'

function DragGhostCard({ item }: { item: Item }) {
  return (
    <Card className="shadow-2xl ring-2 ring-[var(--primary)] opacity-50 rotate-1">
      <CardContent className="p-3 flex items-center gap-3">
        <GripVertical className="h-4 w-4 text-[var(--primary)] shrink-0" />
        <span className="font-medium flex-1 truncate">{item.name}</span>
        <span className="text-sm text-[var(--muted-foreground)]">{item.quantity}×</span>
      </CardContent>
    </Card>
  )
}

interface ItemListProps {
  listItems: Item[]
  filtered: Item[]
  storeGroups: [string | undefined, Item[]][] | null
  stores: Store[]
  categories: Category[]
  productPrices: ProductPrice[]
  isDraggable: boolean
  shoppingMode: boolean
  isCompleted: boolean
  selectionMode: boolean
  selectedItems: Set<string>
  onDragEnd: (event: DragEndEvent) => void
  onToggle: (id: string, isPurchased: boolean) => void
  onEdit: (item: Item) => void
  onDelete: (id: string) => void
  onSelect: (id: string) => void
}

export function ItemList({
  listItems,
  filtered,
  storeGroups,
  stores,
  categories,
  productPrices,
  isDraggable,
  shoppingMode,
  isCompleted,
  selectionMode,
  selectedItems,
  onDragEnd,
  onToggle,
  onEdit,
  onDelete,
  onSelect,
}: ItemListProps) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const activeItem = activeId ? (filtered.find((i) => i.id === activeId) ?? null) : null

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  function handleDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id))
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null)
    onDragEnd(event)
  }

  const sharedCardProps = {
    shoppingMode,
    isCompleted,
    selectionMode,
    categories,
    stores,
    productPrices,
    onToggle,
    onEdit,
    onDelete,
    onSelect,
  }

  return (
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
                {groupItems.map((item) => (
                  <SortableItemCard
                    key={item.id}
                    item={item}
                    isDraggable={false}
                    isSelected={selectedItems.has(item.id)}
                    {...sharedCardProps}
                  />
                ))}
              </div>
            )
          })}
        </div>
      ) : isDraggable ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <SortableContext items={filtered.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            {filtered.map((item) => (
              <SortableItemCard
                key={item.id}
                item={item}
                isDraggable={true}
                isSelected={selectedItems.has(item.id)}
                {...sharedCardProps}
              />
            ))}
          </SortableContext>
          <DragOverlay>
            {activeItem ? <DragGhostCard item={activeItem} /> : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <>
          {filtered.map((item) => (
            <SortableItemCard
              key={item.id}
              item={item}
              isDraggable={false}
              isSelected={selectedItems.has(item.id)}
              {...sharedCardProps}
            />
          ))}
        </>
      )}
    </div>
  )
}
