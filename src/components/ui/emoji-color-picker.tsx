'use client'
import { Label } from '@/components/ui/label'

interface EmojiColorPickerProps {
  emoji: string
  color: string
  emojiOptions: string[]
  onEmojiChange: (emoji: string) => void
  onColorChange: (color: string) => void
  previewName?: string
}

export function EmojiColorPicker({
  emoji,
  color,
  emojiOptions,
  onEmojiChange,
  onColorChange,
  previewName,
}: EmojiColorPickerProps) {
  return (
    <>
      <div className="space-y-2">
        <Label>Ícone</Label>
        <div className="flex flex-wrap gap-2">
          {emojiOptions.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => onEmojiChange(e)}
              aria-label={`Selecionar ícone ${e}`}
              aria-pressed={emoji === e}
              className={`text-xl p-1.5 rounded border-2 transition-colors cursor-pointer ${
                emoji === e ? 'border-[var(--primary)]' : 'border-[var(--border)]'
              }`}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <Label>Cor</Label>
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={color}
            onChange={(e) => onColorChange(e.target.value)}
            className="h-9 w-16 rounded cursor-pointer border border-[var(--border)]"
          />
          <span className="text-sm text-[var(--muted-foreground)]">{color}</span>
        </div>
      </div>
      <div className="flex items-center gap-3 p-3 rounded-lg bg-[var(--secondary)]">
        <span className="text-2xl">{emoji}</span>
        <span className="font-medium">{previewName || 'Prévia'}</span>
        <div className="h-3 w-3 rounded-full ml-auto" style={{ backgroundColor: color }} />
      </div>
    </>
  )
}
