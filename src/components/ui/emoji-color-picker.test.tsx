import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { EmojiColorPicker } from './emoji-color-picker'

const EMOJI_OPTIONS = ['🏪', '🛒', '📦']

function renderPicker(overrides?: Partial<Parameters<typeof EmojiColorPicker>[0]>) {
  const props = {
    emoji: '🏪',
    color: '#6366f1',
    emojiOptions: EMOJI_OPTIONS,
    onEmojiChange: vi.fn(),
    onColorChange: vi.fn(),
    ...overrides,
  }
  return { ...render(<EmojiColorPicker {...props} />), props }
}

describe('EmojiColorPicker', () => {
  it('renders all emoji options as buttons', () => {
    renderPicker()
    for (const e of EMOJI_OPTIONS) {
      expect(
        screen.getByRole('button', { name: new RegExp(e) })
      ).toBeInTheDocument()
    }
  })

  it('marks the active emoji with aria-pressed="true"', () => {
    renderPicker({ emoji: '🛒' })
    expect(
      screen.getByRole('button', { name: /🛒/ })
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('button', { name: /🏪/ })
    ).toHaveAttribute('aria-pressed', 'false')
  })

  it('calls onEmojiChange with the clicked emoji', async () => {
    const onEmojiChange = vi.fn()
    renderPicker({ onEmojiChange })
    await userEvent.click(screen.getByRole('button', { name: /📦/ }))
    expect(onEmojiChange).toHaveBeenCalledOnce()
    expect(onEmojiChange).toHaveBeenCalledWith('📦')
  })

  it('shows the previewName in the preview row', () => {
    renderPicker({ previewName: 'Minha Loja' })
    expect(screen.getByText('Minha Loja')).toBeInTheDocument()
  })

  it('shows "Prévia" when previewName is empty', () => {
    renderPicker({ previewName: '' })
    expect(screen.getByText('Prévia')).toBeInTheDocument()
  })

  it('shows the active emoji in the preview row', () => {
    const { container } = renderPicker({ emoji: '🛒' })
    // The preview emoji is the one in the bottom row (text-2xl span)
    const previewSpan = container.querySelector('.text-2xl')
    expect(previewSpan?.textContent).toBe('🛒')
  })

  it('shows the current color hex value as text', () => {
    renderPicker({ color: '#ff0000' })
    expect(screen.getByText('#ff0000')).toBeInTheDocument()
  })
})
