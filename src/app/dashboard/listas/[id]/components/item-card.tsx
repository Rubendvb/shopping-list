'use client'
import React, { useMemo } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Pencil, Trash2, CheckCircle2, Circle, GripVertical } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { formatCurrency, cn } from '@/lib/utils'
import { normalizeUnit, unitAbbr } from '@/lib/units'
import { getPriceAlert } from '@/lib/price-alert'
import type { Item, Category, Store, ProductPrice } from '@/types'

export const priorityLabel = { HIGH: '↑ Alta', MEDIUM: '— Média', LOW: '↓ Baixa' }
export const priorityColor = {
  HIGH: 'destructive' as const,
  MEDIUM: 'warning' as const,
  LOW: 'secondary' as const,
}
export const priorityOrder = { HIGH: 0, MEDIUM: 1, LOW: 2 }

interface ItemCardProps {
  item: Item
  isDraggable: boolean
  shoppingMode: boolean
  isCompleted: boolean
  selectionMode?: boolean
  isSelected?: boolean
  categories: Category[]
  stores: Store[]
  productPrices: ProductPrice[]
  onToggle: (id: string, isPurchased: boolean) => void
  onEdit: (item: Item) => void
  onDelete: (id: string) => void
  onSelect?: (id: string) => void
}

export const SortableItemCard = React.memo(function SortableItemCard({
  item,
  isDraggable,
  shoppingMode,
  isCompleted,
  selectionMode,
  isSelected,
  categories,
  stores,
  productPrices,
  onToggle,
  onEdit,
  onDelete,
  onSelect,
}: ItemCardProps) {
  const priceAlert = useMemo(() => {
    if (!item.estimatedPrice || !item.storeId) return null
    return getPriceAlert(item.name, item.estimatedPrice, item.storeId, productPrices, stores)
  }, [item.name, item.estimatedPrice, item.storeId, productPrices, stores])

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !isDraggable,
  })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    position: 'relative',
  }

  const category = categories.find((c) => c.id === item.categoryId)
  const store = stores.find((s) => s.id === item.storeId)

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <Card
        onClick={selectionMode ? () => onSelect?.(item.id) : undefined}
        className={cn(
          'select-none transition-opacity group animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none',
          item.isPurchased && !selectionMode && 'opacity-60',
          isDragging && 'opacity-30',
          selectionMode && 'cursor-pointer touch-manipulation',
          selectionMode && isSelected && 'ring-2 ring-[var(--primary)]'
        )}
      >
        <CardContent className={cn('flex items-center gap-3', shoppingMode ? 'p-4' : 'p-3')}>
          {selectionMode && (
            <Checkbox
              checked={!!isSelected}
              onCheckedChange={() => onSelect?.(item.id)}
              // O card inteiro já seleciona: sem isso o clique contaria duas vezes
              onClick={(e) => e.stopPropagation()}
              aria-label={isSelected ? 'Desselecionar item' : 'Selecionar item'}
              className="shrink-0 h-5 w-5"
            />
          )}

          {!isCompleted && !shoppingMode && !selectionMode && (
            <div className="flex items-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-150">
              <button
                onClick={() => onDelete(item.id)}
                aria-label="Excluir item"
                className="flex items-center justify-center h-10 w-10 md:h-auto md:w-auto md:p-1 rounded hover:bg-red-100 dark:hover:bg-red-950 text-red-400 hover:text-red-600 transition-colors cursor-pointer"
                style={{ touchAction: 'manipulation' }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => onEdit(item)}
                aria-label="Editar item"
                className="flex items-center justify-center h-10 w-10 md:h-auto md:w-auto md:p-1 rounded hover:bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                style={{ touchAction: 'manipulation' }}
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={cn(
                  'font-medium',
                  shoppingMode && 'text-lg',
                  item.isPurchased &&
                    !selectionMode &&
                    'line-through text-[var(--muted-foreground)]'
                )}
              >
                {item.name}
              </span>
              <span
                className={cn(
                  'text-[var(--muted-foreground)]',
                  shoppingMode ? 'text-base' : 'text-sm'
                )}
              >
                {item.quantity}
                {normalizeUnit(item.unit) ? ` ${unitAbbr(normalizeUnit(item.unit)!)}` : 'x'}
              </span>
              {!shoppingMode && !selectionMode && (
                <>
                  <Badge variant={priorityColor[item.priority]} className="text-xs">
                    {priorityLabel[item.priority]}
                  </Badge>
                  {category && (
                    <span className="text-xs bg-[var(--secondary)] px-1.5 py-0.5 rounded">
                      {category.icon} {category.name}
                    </span>
                  )}
                  {store && (
                    <span
                      className="text-xs px-1.5 py-0.5 rounded font-medium"
                      style={{
                        backgroundColor: `${store.color ?? '#6366f1'}33`,
                        color: store.color ?? '#6366f1',
                      }}
                    >
                      {store.icon} {store.name}
                    </span>
                  )}
                  {priceAlert?.status === 'best' && (
                    <Badge variant="success" className="text-xs">
                      Melhor preço
                    </Badge>
                  )}
                  {priceAlert?.status === 'tie' && (
                    <Badge variant="outline" className="text-xs">
                      Empate
                    </Badge>
                  )}
                  {priceAlert?.status === 'above' && priceAlert.betterStoreNames.length > 0 && (
                    <Badge variant="warning" className="text-xs">
                      ↓ {priceAlert.betterStoreNames.join(', ')} · -
                      {formatCurrency(priceAlert.savings)}
                    </Badge>
                  )}
                </>
              )}
            </div>
            {!shoppingMode && !selectionMode && item.notes && (
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5 truncate">{item.notes}</p>
            )}
          </div>

          {!shoppingMode && !selectionMode && (
            <div className="text-right shrink-0">
              {item.estimatedPrice && (
                <p className="text-sm font-medium">
                  {formatCurrency(Math.round(item.estimatedPrice * item.quantity))}
                </p>
              )}
              {item.estimatedPrice && (
                <p className="text-xs text-[var(--muted-foreground)]">
                  {formatCurrency(item.estimatedPrice)}/
                  {normalizeUnit(item.unit) ? unitAbbr(normalizeUnit(item.unit)!) : 'un'}
                </p>
              )}
            </div>
          )}

          {!selectionMode && (
            <button
              onClick={() => onToggle(item.id, !item.isPurchased)}
              aria-label={item.isPurchased ? 'Desmarcar item' : 'Marcar como comprado'}
              // Margem negativa: área de toque de 40px no mobile sem tirar espaço do nome
              className={cn(
                'shrink-0 flex items-center justify-center h-10 w-10 md:h-auto md:w-auto md:m-0 cursor-pointer disabled:cursor-default',
                shoppingMode ? '-m-1' : '-m-2.5'
              )}
              style={{ touchAction: 'manipulation' }}
              disabled={isCompleted}
            >
              {item.isPurchased ? (
                <CheckCircle2
                  className={cn(shoppingMode ? 'h-8 w-8' : 'h-5 w-5', 'text-green-500')}
                />
              ) : (
                <Circle
                  className={cn(
                    shoppingMode ? 'h-8 w-8' : 'h-5 w-5',
                    'text-[var(--muted-foreground)]'
                  )}
                />
              )}
            </button>
          )}

          {/* Na borda direita: alcance do polegar de quem é destro */}
          {isDraggable && (
            <button
              {...listeners}
              className="shrink-0 -mr-2 md:mr-0 cursor-grab active:cursor-grabbing touch-none flex items-center justify-center h-10 w-10 md:h-6 md:w-6 text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
              aria-label="Arrastar para reordenar"
              tabIndex={-1}
            >
              <GripVertical className="h-4 w-4" />
            </button>
          )}
        </CardContent>
      </Card>
    </div>
  )
})
