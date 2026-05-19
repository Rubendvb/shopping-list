'use client'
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
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { Badge } from '@/components/ui/badge'
import { SortableItemCard } from './item-card'
import type { Item, Category, Store, ProductPrice } from '@/types'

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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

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
                    shoppingMode={shoppingMode}
                    isCompleted={isCompleted}
                    selectionMode={selectionMode}
                    isSelected={selectedItems.has(item.id)}
                    categories={categories}
                    stores={stores}
                    productPrices={productPrices}
                    onToggle={onToggle}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onSelect={onSelect}
                  />
                ))}
              </div>
            )
          })}
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={filtered.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            {filtered.map((item) => (
              <SortableItemCard
                key={item.id}
                item={item}
                isDraggable={isDraggable}
                shoppingMode={shoppingMode}
                isCompleted={isCompleted}
                selectionMode={selectionMode}
                isSelected={selectedItems.has(item.id)}
                categories={categories}
                stores={stores}
                productPrices={productPrices}
                onToggle={onToggle}
                onEdit={onEdit}
                onDelete={onDelete}
                onSelect={onSelect}
              />
            ))}
          </SortableContext>
        </DndContext>
      )}
    </div>
  )
}
