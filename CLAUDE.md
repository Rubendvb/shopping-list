# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A frontend-only shopping list / purchase manager app. Single-user, no authentication, no backend. All data persists in localStorage via Zustand.

See `CONTEXT.md` for a detailed description of the features (in Portuguese).

## Stack

| Layer               | Choice                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------- |
| Framework           | Next.js 16 (App Router)                                                                  |
| Styling             | Tailwind CSS v4 with CSS custom properties                                               |
| State / Persistence | Zustand v5 + `persist` middleware → localStorage                                         |
| Theme               | next-themes (dark mode)                                                                  |
| PWA                 | Web App Manifest + Service Worker manual (`public/sw.js`, `components/pwa-register.tsx`) |
| OCR                 | tesseract.js v7 (lazy-loaded; worker/core/`por` data from jsDelivr on first use)         |

## Development Commands

```bash
npm run dev           # Start dev server (http://localhost:3000)
npm run build         # Production build
npm run lint          # ESLint
npm run lint:fix      # ESLint + auto-fix
npm run format        # Prettier write
npm run format:check  # Prettier check (CI)
npm run test:run      # Vitest, single run (npm run test = watch mode)
npx tsc --noEmit      # Type check, tests included
```

## Architecture

```
src/
  app/
    dashboard/        # All pages — all Client Components
      page.tsx        # Home: summary stats + recent active lists
      listas/         # Lists page + [id] detail page
        [id]/
          components/ # add-item-form, budget-card, edit-item-dialog,
                      # edit-list-dialog, item-card, price-alert-banner,
                      # price-tag-scanner, suggestion-hint
          list-detail-client.tsx
      precos/         # Price comparison page (centralized product prices)
      lojas/          # Stores management (add/delete custom stores)
      estatisticas/   # Statistics page
      historico/      # Purchase history page
      categorias/     # Categories management
      configuracoes/  # Backup/restore (export/import JSON)
  components/
    ui/               # Primitive components
      currency-input.tsx    # Masked R$ input — value/onChange in cents (integer)
      confirm-dialog.tsx    # Reusable AlertDialog wrapper (replaces window.confirm)
      dropdown-menu.tsx     # DropdownMenu wrapper (@radix-ui/react-dropdown-menu)
      item-name-input.tsx   # Autocomplete input using useItemSuggestions
      toaster.tsx           # Renders active toasts (mounted in dashboard/layout.tsx)
      toast.tsx             # Toast primitive component
      badge.tsx             # Badge primitive
      tabs.tsx              # Tabs primitive
      progress.tsx          # Progress bar primitive
      skeleton.tsx          # Skeleton loading primitive
    global-search.tsx # Cmd+K / Ctrl+K search modal (across all active lists)
    pwa-register.tsx  # Registers public/sw.js on mount and has it cache each page opened (client component, mounted in dashboard/layout.tsx)
    error-boundary.tsx# React error boundary wrapper
    sidebar.tsx       # Navigation sidebar with mobile hamburger
    theme-toggle.tsx  # Dark/light mode toggle
  store/
    use-app-store.ts  # Zustand store — assembles all slices + importData
    migrations.ts     # STORE_VERSION, migrateState() — pure, used on load and on backup import
    backup.ts         # buildBackup(), parseBackup() — export, validation and migration of backups
    store-types.ts    # AppStore, DataSlice, ImportDataInput types
    helpers.ts        # genId(), now(), upsertProductPrice(), dedupeProductPrices(),
                      # renameProductPrices(), MAX_PRICE_HISTORY
    slices/
      lists-slice.ts      # lists, history, userTemplates state + list actions
      items-slice.ts      # items state + item actions
      prices-slice.ts     # priceHistory, productPrices state + price actions
      categories-slice.ts # categories state + category actions
      stores-slice.ts     # stores state + store actions
  lib/
    utils.ts          # cn(), formatCurrency(), parseCurrencyToCents(), calcEstimated(), calcActual()
    categories.ts     # DEFAULT_CATEGORIES (stable string IDs)
    stores.ts         # DEFAULT_STORES
    units.ts          # Unit type, UNITS list, normalizeUnit(), unitAbbr()
    templates.ts      # TEMPLATES — 4 pre-built list templates
    price-alert.ts    # getPriceAlert() — compares item price vs other stores
    price-tag.ts      # parsePriceTag() — name + price from OCR words (pure, tested)
    price-tag-ocr.ts  # recognizePriceTag() — tesseract.js passes over a photo (browser only)
  hooks/
    use-mounted.ts         # Returns true only after client mount
    use-toast.ts           # Zustand mini-store; call toast(msg, variant) from anywhere
    use-global-search.ts   # Zustand mini-store for global search modal open/close
    use-item-suggestions.ts# Autocomplete suggestions from productPrices + items history
    use-list-filters.ts    # Filtering + sorting logic for the list detail page
    use-statistics.ts      # Statistics calculations with period filtering
  test/
    setup.ts                # Vitest setup (jest-dom matchers)
    reset-app-store.ts      # resetAppStore(state?) — real store in its initial state, for tests
    service-worker.test.ts  # Tests for public/sw.js
  types/
    index.ts          # Shared TypeScript types
```

## Key Patterns

### All pages are Client Components

Every page under `dashboard/` is `"use client"`. Pages read directly from `useAppStore` — no Server Components, no API calls.

### SSR hydration guard

All pages call `useMounted()` and return `null` before mount. This prevents localStorage data from flashing on the server render. Never render store data without checking `mounted` first.

### Zustand store — slice architecture

The store is split into slices assembled in `use-app-store.ts`. Each slice file exports a `create*Slice` factory and its slice interface type. The combined type is `AppStore` from `store/store-types.ts`.

State: `lists`, `items`, `categories`, `history`, `stores`, `priceHistory`, `productPrices`, `userTemplates`

Actions:

- **Lists**: `addList`, `updateList`, `deleteList`, `completeList`, `duplicateList`, `deleteHistory`, `saveListAsTemplate`, `deleteUserTemplate`
- **Items**: `addItem`, `updateItem`, `deleteItem`, `restoreItem`, `reorderItems`
- **Prices**: `getProductBestPrice`, `updateProductPrice`, `addProductPrice`, `removeProductPrice`, `cleanPriceHistory`, `mergeProducts`
- **Categories**: `addCategory`, `deleteCategory`
- **Stores**: `addStore`, `deleteStore`
- **Data**: `importData`

Key action semantics:

- `completeList(id)` builds a `PurchaseHistory` snapshot from current items and marks the list as completed.
- `duplicateList(id, clearPrices?)` copies the list and all its items (with `isPurchased: false` and no `actualPrice`; `clearPrices` also drops `estimatedPrice`), returns the new list ID.
- `deleteHistory(id)` removes one `PurchaseHistory` entry.
- `saveListAsTemplate(listId, name)` saves the items of a list (name, quantity, unit, category, priority — no prices) as a `UserTemplate`; `deleteUserTemplate(id)` removes it.
- `restoreItem(item)` undoes a deletion: puts the item back exactly as it was, without writing to the price tables. Returns `false` when the list is gone or the item (same id or name) is already there. Use it instead of `addItem` for undo.
- `getProductBestPrice(productKey)` returns the cheapest `ProductPrice` or `null`.
- `cleanPriceHistory(days)` removes `priceHistory` records older than `days` and returns how many were removed.
- `mergeProducts(sourceKey, targetKey)` moves the prices of one product to another, keeping the most recent one per store. `priceHistory` is left as is.
- `deleteCategory(id)` also clears `categoryId` on all items that referenced the deleted category.
- `deleteStore(id)` also clears `storeId` on all items that referenced the deleted store and removes its entries from `productPrices`.
- `reorderItems(listId, orderedIds)` updates the `order` field of all items in the list according to the new ID array.
- `updateProductPrice(productKey, storeId, priceCents)` updates an existing entry of `productPrices` without mutating items or `priceHistory`; no-op if the entry doesn't exist.
- `addProductPrice(productName, storeId, priceCents)` adds a store price and records it in `priceHistory`; returns `false` if the product already has a price at that store. `removeProductPrice(productKey, storeId)` removes it.
- `importData(data)` replaces the entire store state (used by the backup restore flow), except `userTemplates` when the backup doesn't have that field: the current templates are kept. Always pass data that went through `parseBackup()`.
- `addItem` auto-assigns `order = max(existing orders) + 1` so new items always land at the bottom in manual sort. Returns `false` if an item with the exact same name already exists in the list. It also upserts the price into `productPrices`.
- `updateItem` returns `false` if the new name duplicates an existing item. It automatically syncs the product name in `priceHistory` and `productPrices` for global name corrections, and upserts the new price. **Price field semantics**: a key absent from `data` preserves the current value; a key present with `undefined` clears the field (e.g., `{ estimatedPrice: undefined }` zeroes the price). **Sync priority**: `actualPrice` is synced to `productPrices` only when it actually changed (`newActualPrice !== current.actualPrice`); otherwise `estimatedPrice` is synced if it was part of the update. This prevents the edit dialog (which always re-sends the current `actualPrice`) from blocking `estimatedPrice` updates to the comparator. **Renaming onto an existing product** merges the prices of both, keeping the most recent one per store (`renameProductPrices`); if only the name changed and the target already has a price at that store, no new price is recorded.

### Store helpers (`store/helpers.ts`)

- `genId()` — crypto.randomUUID() with Math.random fallback
- `now()` — ISO timestamp string
- `upsertProductPrice(current, name, storeId, price, t)` — upserts a `ProductPrice` entry by `productKey + storeId`
- `dedupeProductPrices(prices)` — keeps the most recent entry per `productKey + storeId`
- `renameProductPrices(current, oldKey, newName)` — moves prices to another product name, merging duplicates
- `MAX_PRICE_HISTORY = 1000` — cap for `priceHistory` array

### Money

All prices stored as **integers (cents)** in the store. Use `formatCurrency(cents)` to display. List and item actions accept reais (floats) and multiply by 100 internally; the price actions (`updateProductPrice`, `addProductPrice`) take cents. `calcEstimated()` and `calcActual()` in `lib/utils.ts` sum item prices.

### Unit field

Item units use the typed `Unit = 'UN' | 'KG' | 'G' | 'L' | 'ML' | 'CX' | 'PCT'` enum from `lib/units.ts`. Display via `unitAbbr()`. Legacy free-text values are normalized on-the-fly with `normalizeUnit()` — no store migration needed.

### Currency input

`<CurrencyInput value={cents} onChange={setCents} />` — accepts/emits integers (cents). List and item actions take reais (floats), so divide by 100 at the call site: `estimatedPrice: price / 100`.

### Toast notifications

Call `toast(message, variant?)` from `@/hooks/use-toast` anywhere in the component tree. Variants: `'default'` | `'success'` | `'destructive'`. The `Toaster` component is mounted once in `dashboard/layout.tsx` and auto-dismisses after 3 s.

Accessibility: each `Toast` carries `role="status" aria-live="polite"` for default/success variants and `role="alert" aria-live="assertive"` for destructive. The `ToastViewport` has `aria-label="Notificações"`. Do not change these attributes.

### Confirmation dialogs

Use `<ConfirmDialog>` from `@/components/ui/confirm-dialog` instead of `window.confirm()`. Props: `open`, `onOpenChange`, `title`, `description`, `confirmLabel`, `cancelLabel`, `variant` (`'default'` | `'destructive'`), `onConfirm`.

### Global Search

`<GlobalSearch>` from `components/global-search.tsx` is a modal (mounted in `dashboard/layout.tsx`) that searches items across all active lists. Triggered by `Cmd+K` / `Ctrl+K`. State managed by `useGlobalSearch` (Zustand mini-store in `hooks/use-global-search.ts`). Results are grouped by list; clicking navigates to the list detail page.

### Item name autocomplete

`<ItemNameInput>` from `components/ui/item-name-input.tsx` wraps a text input with a keyboard-navigable dropdown powered by `useItemSuggestions(query)`. Suggestions are seeded from `productPrices` (showing best known price) and enriched with category/unit from `items`. Up to 6 suggestions, prefix matches first. Used in the add-item form and edit-item dialog.

### Price tag scanner (camera → name + price)

In the mobile add-item dialog, a camera button next to the name field (`price-tag-scanner.tsx`) opens the rear camera via `<input type="file" accept="image/*" capture="environment">` — no permission prompt, works without HTTPS. The photo of the shelf tag is read on-device:

- `lib/price-tag-ocr.ts` — `recognizePriceTag(blob, { signal, onProgress })` dynamically imports tesseract.js (never in the page bundle), uses Sauvola thresholding (`thresholding_method: '2'`) and sparse-text PSM, and returns one `OcrWord[]` per pass. Each pass also re-reads the tallest number in isolation (PSM 8 and 7) because huge digits next to a small "R$"/superscript cents are often misread. If a pass has no confident price, it reruns at a smaller scale (`PASS_SIDES = [1400, 700]`). Closing the dialog aborts and terminates the worker. The "Estimating resolution as N" console errors come from Tesseract itself and are harmless — setting `user_defined_dpi` silences them but was measured to make recognition worse.
- `lib/price-tag.ts` — `parsePriceTag(passes, { knownNames, ignoreTerms })` is pure and unit-tested. Price = tallest price-like text; per-kg/L prices and the "DE" price of promotions are penalized; on atacarejo tags the price under/next to the "Varejo" label wins (unit price — the "Atacado" one only applies to bulk buys); low-confidence or doubtful readings return **no price** (a wrong price would pollute the comparator), including a per-kg price smaller than the name text (the main price went unread). Name = most prominent text phrase (prefers above the price, joins a wrapped 2nd line, skips store names/codes/dates, "Varejo"/"Atacado" labels and fardo codes like "FD6"), title-cased ("TIPO1" → "Tipo 1"), then swapped for a close `productPrices` name via `matchKnownProductName()` (numbers like 5kg/T1 must match exactly).
- `add-item-form.tsx` `handleScan` fills only empty fields or fields filled by a previous scan (`lastScanRef`), never what the user typed, and toasts what was read.

### List filters and sorting (`use-list-filters.ts`)

`useListFilters({ items, categories, stores, search, filterCategory, filterStatus, sortBy })` returns `{ filtered, storeGroups }`.

Sort modes (`SortMode`): `'priority'` | `'name'` | `'category'` | `'store'` | `'manual'`

When `sortBy === 'store'`, `storeGroups` is a `[storeId | undefined, Item[]][]` array for rendering items grouped by store. In all modes, purchased items always sort after pending.

### Statistics (`use-statistics.ts`)

`useStatistics(period)` computes aggregated purchase data from `history`. Returns `totalSpent`, `avgPerList`, `listsCompleted`, `categoryStats`, `topItems`, `suggestions`, `monthlyData`, `maxMonthly`, `hasData`. Period options: `'last-month'` | `'last-3-months'` | `'last-6-months'` | `'this-year'` | `'all'`. Dates are stored in UTC; months are grouped by the user's local date, so never slice the ISO string to get a day or month (use `toLocalDateKey()` from `lib/utils.ts`).

### List templates (`lib/templates.ts`)

`TEMPLATES` is an array of 4 pre-built templates: `mercado-basico`, `churrasco`, `faxina`, `festa`. Each has `id`, `name`, `description`, and `items: TemplateItem[]` (name, quantity, unit, categoryId, priority). Used on the new-list flow to pre-populate items. Templates saved by the user (`UserTemplate`) live in the store (`userTemplates`) and are listed before these.

### Price alert (`lib/price-alert.ts`)

`getPriceAlert(name, priceCents, currentStoreId, productPrices, stores)` compares an item's price against other stores. Returns `PriceAlert | null`:

- `{ status: 'best' }` — cheapest store
- `{ status: 'tie', tiedStoreNames }` — tied with others at the same price
- `{ status: 'above', betterStoreNames, savings, bestPrice }` — a cheaper store exists

Returns `null` when there's no comparison data (fewer than 2 stores with prices for that product).

### Shopping mode

`list-detail-client.tsx` has a local `shoppingMode` boolean state. When active: budget card, filters, add-item form, and edit/delete buttons are hidden; checkboxes and item names are enlarged for easy one-handed use. Does not touch the store.

The page's outer wrapper uses `pb-24 md:pb-6` when the FAB (add-item form) is visible (i.e., `!shoppingMode && !list.isCompleted`) so that the last list item is never hidden behind the floating button on mobile.

### List detail header actions

On **mobile**, secondary actions (Edit list, Duplicate, Share) are collapsed into a `DropdownMenu` (⋯ button) to avoid header overflow. Primary actions (Shopping mode toggle, Complete) remain inline. On **desktop** (`md+`), all buttons are shown inline. Use `<DropdownMenu>` from `@/components/ui/dropdown-menu` for any new overflow menus.

### Share list

`shareList()` in `list-detail-client.tsx` generates a plain-text shopping list (`✓`/`□` per item with quantity, unit and total price). Uses `navigator.share` (Web Share API) when available — shows native share sheet and toasts on success. Falls back to `navigator.clipboard.writeText` with a "copied" toast. Catches `AbortError` silently (user cancelled).

### Manual sort (drag & drop)

`Item` has an `order?: number` field. Select "Manual" in the sort dropdown to enable drag handles (⠿ `GripVertical`). Uses `@dnd-kit/core` + `@dnd-kit/sortable`. `PointerSensor` has `activationConstraint: { distance: 8 }` to prevent drag/scroll conflict on mobile. The drag handle uses `touch-none` and a 40×40 px touch target on mobile. On drag end, `reorderItems` is called with the new full order. In manual mode, pending items always sort before purchased items within each group; `order` determines position within each group.

**Filter guard**: `handleDragEnd` returns early with a destructive toast if any filter is active (`search`, `filterCategory !== 'all'`, or `filterStatus !== 'all'`). Dragging while filtered would silently corrupt the global order.

### Responsive action buttons

Item action buttons (edit, delete) use `opacity-100 md:opacity-0 md:group-hover:opacity-100` so they are always visible on mobile and appear on hover on desktop. Touch targets on mobile use `h-10 w-10` (40 px). Always include `aria-label` on icon-only buttons.

### Category IDs

`DEFAULT_CATEGORIES` uses stable string IDs so they don't regenerate across store initializations. Current default categories (ordered as they appear in dropdowns):

`cat-hortifruti` · `cat-acougue` · `cat-padaria` · `cat-frios` · `cat-mercado` (Mercearia) · `cat-congelados` · `cat-bebidas` · `cat-limpeza` · `cat-higiene` · `cat-utilidades` · `cat-eletronicos` · `cat-outros`

Note: `cat-mercado` ID is kept for backward compatibility — it was renamed from "Mercado" to "Mercearia" in v1.

### Default stores (`lib/stores.ts`)

`DEFAULT_STORES` contains 13 pre-configured stores with stable IDs: `store-assai`, `store-atacadao`, `store-guanabara`, `store-mundial`, `store-prezunic`, `store-carrefour`, `store-ml`, `store-amazon`, `store-shopee`, `store-summer`, `store-rede-economia`, `store-riosul`, `store-supermarket`. The `/dashboard/lojas` page allows adding/deleting custom stores (default stores cannot be deleted).

### Price Comparator & Stores

The app includes a globally decoupled price comparator that tracks item prices across different stores.

- Store state: `stores` contains default and custom stores. `productPrices` tracks `{ productKey, productName, storeId, price, updatedAt }`. `priceHistory` serves as a historical log (capped at `MAX_PRICE_HISTORY = 1000`).
- Duplicate validation: `addItem` / `updateItem` strictly prevent adding items with the exact same name in a single list.
- Price badges: In `list-detail-client.tsx`, items display badges via `getPriceAlert()`: green for "Best price", outline for "Tie", and amber ("↓ Loja · -R$ X,XX") showing where to save and how much.
- Suggestions: When adding an item, a `<SuggestionHint>` appears with the minimum and average prices (if different), allowing 1-click apply of store and price.
- Ties handling: If multiple stores share the lowest price, the badge will list all of them joined by comma.
- Centralized View (`/dashboard/precos`): Displays all product prices grouped by `productKey`. Shows "Best price" badges, supports searching, adding new store prices (`addProductPrice`), and removing them.

### LocalStorage quota guard

The store's `setItem` wrapper catches `DOMException` with name `QuotaExceededError` and fires a destructive toast: "Armazenamento cheio. Exporte um backup e limpe o histórico."

### Store versioning and migration

The persisted schema is v7 (`STORE_VERSION` in `store/migrations.ts`). `migrateState(persisted, fromVersion)` runs automatically on version mismatch, and also on backup import:

- v0 → v1: renames "Mercado" → "Mercearia", inserts `cat-congelados` and `cat-utilidades`.
- v1 → v2: assigns sequential `order` values to items that lack the field.
- v2 → v3: initializes `stores` with default stores and creates an empty array for `priceHistory`.
- v3 → v4: inserts any new default stores that might be missing in the existing state.
- v4 → v5: seeds `productPrices` from `priceHistory` (latest price per product+store pair).
- v5 → v6: initializes `userTemplates`.
- v6 → v7: removes duplicated `productPrices`, keeping the most recent per product+store pair.

When adding future breaking changes, bump `STORE_VERSION`, extend `migrateState` with a `fromVersion < N` block and add a test to `migrations.test.ts`. Keep the function pure (never mutate the input).

### Backup (`store/backup.ts`)

`buildBackup(state)` produces the exported JSON, including `schemaVersion`. `parseBackup(raw)` validates every record, migrates the data to the current schema and throws `InvalidBackupError` (with the `path` of the invalid field) instead of importing bad data. Files without `schemaVersion` have their version inferred from the fields present. When adding a persisted field, add it to `PersistedState`, `buildBackup`, `parseBackup` and `importData`.

### Service worker (`public/sw.js`)

Static files (`/_next/static/`, `/icons/`) are cache-first; pages are network-first with fallback to the cached page, then to `/dashboard`. Only `res.ok` responses are cached, and `activate` removes errors stored by previous versions without discarding the good entries. Registered in production only: test changes with `npm run build && npm run start`.

Navigation inside the app never requests the page's HTML, so `PwaRegister` sends the worker a `CACHE_PAGE` message on every route change and the worker stores that page. A page never opened online on the device (a list created offline, for example) still falls back to the content of `/dashboard`.

### Tests

Use `resetAppStore(state?)` from `@/test/reset-app-store` in `beforeEach` instead of mocking `useAppStore`: tests run against the real actions, and new actions don't break existing mocks.
