# Contexto do Projeto — ListaFácil

## O que é

Aplicativo web de gerenciamento de listas de compras. Single-user, sem autenticação, sem backend. Todos os dados ficam no localStorage do navegador via Zustand.

**Funcionalidades implementadas:**

- CRUD de listas de compras com orçamento
- CRUD de itens por lista (nome, quantidade, unidade, preço estimado, preço real, categoria, loja, prioridade, notas)
  - **Bloqueio de duplicados**: Não permite itens com o mesmo nome na mesma lista
  - **Comparador Global de Preços**: Base de dados de preços desacoplada. Exibe alertas de onde o produto é mais barato ou se o atual é o "Melhor preço" (suportando empates)
  - **Visão Centralizada de Preços (`/dashboard/precos`)**: Agrupa e lista todos os produtos registrados, permitindo editar preços, adicionar novas lojas ou remover registros
  - **Sugestão Inteligente**: Ao adicionar itens, oferece preço mínimo e médio com preenchimento em 1 clique
- Edição de itens via dialog com todos os campos (incluindo preço real e notas)
- Marcar itens como comprados
- Filtro por categoria, status (comprado/pendente) e busca por nome
- Ordenação por prioridade, nome, categoria, loja ou **manual (drag & drop)**
- Agrupamento de itens por loja quando ordenação = "Loja"
- Controle de orçamento com barra colorida (verde/laranja/vermelho) e mensagem de status
- Concluir lista → salva snapshot no histórico (com validação para listas sem itens comprados)
- Histórico de compras com cards expansíveis e detalhamento completo
- Estatísticas: gastos por categoria, gráfico mensal, itens mais comprados, sugestões inteligentes com ação de adicionar; filtro de período
- Gerenciamento de Lojas (`/dashboard/lojas`): cadastro de lojas padrão (13) e personalizadas
- 12 categorias padrão baseadas em seções de supermercado + categorias personalizadas
- Dark mode (next-themes)
- Layout responsivo com sidebar (mobile: hamburger menu)
- Badge de contagem de listas ativas na sidebar
- Modo de compras (exibe apenas checkbox + nome, oculta formulários e filtros)
- Duplicar lista (cópia com itens, `isPurchased: false`)
- Templates de lista pré-configurados (Mercado básico, Churrasco, Faxina doméstica, Festa)
- **Autocomplete de nome de item**: dropdown com sugestões de produtos já registrados (preços, categoria, unidade)
- **Leitura de etiqueta pela câmera** (mobile): botão ao lado do nome fotografa a etiqueta da gôndola e preenche nome e preço com OCR no aparelho (tesseract.js, baixado na 1ª leitura); leitura duvidosa deixa o preço vazio
- **Busca global** (`Cmd+K` / `Ctrl+K`): modal que busca itens em todas as listas ativas
- Compartilhar lista como texto (Web Share API + fallback clipboard)
- Exportar/importar dados como JSON (backup)
- Notificações de feedback (Toasts) e diálogos de confirmação
- PWA: app instalável (`manifest.webmanifest`, ícones) + Service Worker offline (`public/sw.js`): cache-first para assets estáticos (`/_next/static/`, `/icons/`), network-first com fallback para páginas
- Guard de armazenamento cheio: toast de erro quando localStorage lança `QuotaExceededError`

---

## Stack

| Camada                | Tecnologia                                       | Versão |
| --------------------- | ------------------------------------------------ | ------ |
| Framework             | Next.js (App Router)                             | 16.x   |
| Linguagem             | TypeScript                                       | 5.x    |
| Estilização           | Tailwind CSS                                     | v4     |
| Estado / Persistência | Zustand + `persist` middleware                   | v5     |
| UI primitivos         | Radix UI (direto, sem shadcn CLI)                | —      |
| Ícones                | lucide-react                                     | —      |
| Tema                  | next-themes                                      | —      |
| Drag & Drop           | @dnd-kit/core + @dnd-kit/sortable                | —      |
| Utilitários CSS       | clsx + tailwind-merge + class-variance-authority | —      |
| OCR (etiqueta)        | tesseract.js (import dinâmico)                   | 7.x    |

**Sem:** banco de dados, API routes, autenticação, Docker, variáveis de ambiente.

---

## Estrutura de arquivos

```
shopping-list/
└── src/
    ├── app/
    │   ├── layout.tsx              # Root layout: ThemeProvider + metadata PWA
    │   ├── icon.tsx                # Favicon 32×32 via ImageResponse
    │   ├── manifest.ts             # PWA manifest (MetadataRoute.Manifest)
    │   ├── page.tsx                # Redireciona para /dashboard
    │   ├── globals.css             # Variáveis CSS de tema (light/dark) + Tailwind
    │   └── dashboard/
    │       ├── layout.tsx          # Layout com <Sidebar>, <GlobalSearch>, <Toaster> + <PwaRegister>
    │       ├── page.tsx            # Home: cards de resumo + listas recentes
    │       ├── listas/
    │       │   ├── page.tsx        # Wrapper → <ListsClient>
    │       │   ├── lists-client.tsx        # CRUD de listas + templates
    │       │   └── [id]/
    │       │       ├── page.tsx    # Wrapper → <ListDetailClient listId={id}>
    │       │       ├── list-detail-client.tsx  # Detalhe: header, drag & drop, filtros
    │       │       └── components/
    │       │           ├── add-item-form.tsx       # Formulário de adição com autocomplete
    │       │           ├── budget-card.tsx
    │       │           ├── edit-item-dialog.tsx
    │       │           ├── edit-list-dialog.tsx
    │       │           ├── item-card.tsx
    │       │           ├── price-alert-banner.tsx  # Banner de alerta de preço no topo
    │       │           └── suggestion-hint.tsx     # Hint de preço mínimo/médio
    │       ├── precos/
    │       │   ├── page.tsx        # Wrapper → <PricesClient>
    │       │   └── prices-client.tsx       # Visão centralizada de comparação de preços
    │       ├── lojas/
    │       │   ├── page.tsx        # Wrapper → <StoresClient>
    │       │   └── stores-client.tsx       # Gerenciamento de lojas (add/delete custom)
    │       ├── estatisticas/
    │       │   └── page.tsx        # Estatísticas com filtro de período
    │       ├── historico/
    │       │   └── page.tsx        # Histórico com cards expansíveis
    │       ├── categorias/
    │       │   ├── page.tsx        # Wrapper → <CategoriesClient>
    │       │   └── categories-client.tsx
    │       └── configuracoes/
    │           └── page.tsx        # Exportar/importar JSON
    ├── components/
    │   ├── global-search.tsx       # Modal de busca global (Cmd+K / Ctrl+K)
    │   ├── pwa-register.tsx        # Registra public/sw.js no mount (client component)
    │   ├── error-boundary.tsx      # React ErrorBoundary wrapper
    │   ├── sidebar.tsx             # Navegação lateral (mobile-friendly) + badge de contagem
    │   ├── theme-toggle.tsx        # Botão light/dark
    │   └── ui/                     # Primitivos de UI (construídos sobre Radix)
    │       ├── badge.tsx
    │       ├── button.tsx
    │       ├── card.tsx
    │       ├── checkbox.tsx
    │       ├── confirm-dialog.tsx      # AlertDialog reutilizável (substitui window.confirm)
    │       ├── currency-input.tsx      # Input com máscara R$ — value/onChange em centavos
    │       ├── dialog.tsx
    │       ├── dropdown-menu.tsx       # DropdownMenu (@radix-ui/react-dropdown-menu)
    │       ├── input.tsx
    │       ├── item-name-input.tsx     # Input com autocomplete de produtos (useItemSuggestions)
    │       ├── label.tsx
    │       ├── progress.tsx
    │       ├── select.tsx
    │       ├── skeleton.tsx            # Skeleton loaders para o guard de hidratação
    │       ├── tabs.tsx
    │       ├── toast.tsx
    │       └── toaster.tsx             # Renderiza toasts ativos (montado em dashboard/layout.tsx)
    ├── store/
    │   ├── use-app-store.ts        # Monta todos os slices + importData + persist config
    │   ├── migrations.ts           # STORE_VERSION, migrateState() (ao abrir o app e ao importar backup)
    │   ├── backup.ts               # buildBackup(), parseBackup(): exportação, validação e migração
    │   ├── store-types.ts          # AppStore, DataSlice, ImportDataInput
    │   ├── helpers.ts              # genId(), now(), upsertProductPrice(), MAX_PRICE_HISTORY
    │   └── slices/
    │       ├── lists-slice.ts      # lists, history, userTemplates + ações de lista
    │       ├── items-slice.ts      # items + ações de item
    │       ├── prices-slice.ts     # priceHistory, productPrices + ações de preço
    │       ├── categories-slice.ts # categories + ações de categoria
    │       └── stores-slice.ts     # stores + ações de loja
    ├── hooks/
    │   ├── use-mounted.ts          # Retorna true só após mount no client
    │   ├── use-toast.ts            # Mini-store de toasts; chamar toast(msg, variant) de qualquer lugar
    │   ├── use-global-search.ts    # Mini-store Zustand para abrir/fechar o modal de busca global
    │   ├── use-item-suggestions.ts # Autocomplete: sugestões a partir de productPrices + items
    │   ├── use-list-filters.ts     # Filtragem + ordenação dos itens no detalhe da lista
    │   └── use-statistics.ts       # Cálculos e agregações de estatísticas de compras
    ├── types/
    │   └── index.ts                # Tipos compartilhados: List, Item, Category, Store, etc.
    └── lib/
        ├── utils.ts                # cn(), formatCurrency(), parseCurrencyToCents(), calcEstimated(), calcActual()
        ├── units.ts                # Unit, UNITS, normalizeUnit(), unitAbbr()
        ├── categories.ts           # DEFAULT_CATEGORIES (IDs estáveis)
        ├── stores.ts               # DEFAULT_STORES (13 lojas padrão)
        ├── templates.ts            # TEMPLATES: 4 listas pré-configuradas com itens
        └── price-alert.ts          # getPriceAlert() — compara preço do item vs outras lojas
```

---

## Store Zustand — arquitetura de slices

O store é dividido em slices montados em `use-app-store.ts`. Cada arquivo de slice exporta um factory `create*Slice` e sua interface de tipo. O tipo combinado é `AppStore` de `store/store-types.ts`.

Chave localStorage: `"listafacil-storage"` · Versão atual: `7` (`STORE_VERSION` em `store/migrations.ts`)

### Helpers (`store/helpers.ts`)

- `genId()` — `crypto.randomUUID()` com fallback `Math.random`
- `now()` — string ISO do timestamp atual
- `upsertProductPrice(current, name, storeId, price, t)` — encontra entrada por `productKey + storeId`, atualiza in-place ou adiciona
- `dedupeProductPrices(prices)` — mantém o preço mais recente por `productKey + storeId`
- `renameProductPrices(current, oldKey, newName)` — move os preços para outro nome de produto, juntando duplicados
- `MAX_PRICE_HISTORY = 1000` — cap do array `priceHistory`

### Estado

```ts
lists: List[]
items: Item[]
categories: Category[]
history: PurchaseHistory[]
stores: Store[]
priceHistory: PriceRecord[]      // log histórico; limitado a 1000 entradas
productPrices: ProductPrice[]    // tabela atual (upsert); uma entrada por produto+loja
userTemplates: UserTemplate[]    // templates salvos pelo usuário
```

### Actions

| Action                                         | Descrição                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `addList({ name, description?, budget? })`     | Cria lista, retorna `id`                                                                                                                                                                                                                                                                                                                                                              |
| `updateList(id, data)`                         | Atualiza campos parciais de uma lista                                                                                                                                                                                                                                                                                                                                                 |
| `deleteList(id)`                               | Remove lista + itens + histórico associados                                                                                                                                                                                                                                                                                                                                           |
| `completeList(id)`                             | Cria `PurchaseHistory` snapshot e marca `isCompleted: true`                                                                                                                                                                                                                                                                                                                           |
| `duplicateList(id, clearPrices?)`              | Copia lista + itens (`isPurchased: false`, sem `actualPrice`; `clearPrices` também limpa `estimatedPrice`), retorna novo `id`                                                                                                                                                                                                                                                         |
| `deleteHistory(id)`                            | Remove um registro do histórico de compras                                                                                                                                                                                                                                                                                                                                            |
| `saveListAsTemplate(listId, name)`             | Salva os itens da lista (sem preços) como template do usuário                                                                                                                                                                                                                                                                                                                         |
| `deleteUserTemplate(id)`                       | Remove um template do usuário                                                                                                                                                                                                                                                                                                                                                         |
| `addItem({ listId, name, ... })`               | Adiciona item; retorna `false` se duplicado na lista; faz upsert em `productPrices` com `estimatedPrice`                                                                                                                                                                                                                                                                              |
| `updateItem(id, data)`                         | Atualiza item; propaga renomeação para `priceHistory` e `productPrices`; retorna `false` se duplicado. Campos de preço ausentes do payload preservam o valor atual; campos presentes com `undefined` limpam o valor. Sync de preço: `actualPrice` tem prioridade quando muda (`newActualPrice !== current.actualPrice`); se `actualPrice` não mudou, `estimatedPrice` é sincronizado. |
| `deleteItem(id)`                               | Remove item                                                                                                                                                                                                                                                                                                                                                                           |
| `restoreItem(item)`                            | Desfaz a remoção: recoloca o item como era, sem gravar preços; retorna `false` se a lista não existe mais ou o item já está nela                                                                                                                                                                                                                                                      |
| `reorderItems(listId, orderedIds)`             | Atualiza `order` de todos os itens conforme novo array de IDs                                                                                                                                                                                                                                                                                                                         |
| `addCategory({ name, icon?, color? })`         | Cria categoria personalizada                                                                                                                                                                                                                                                                                                                                                          |
| `deleteCategory(id)`                           | Remove categoria + limpa `categoryId` nos itens que a referenciavam                                                                                                                                                                                                                                                                                                                   |
| `addStore({ name, icon?, color? })`            | Cria loja personalizada                                                                                                                                                                                                                                                                                                                                                               |
| `deleteStore(id)`                              | Remove loja, limpa `storeId` nos itens e remove seus `productPrices`                                                                                                                                                                                                                                                                                                                  |
| `updateProductPrice(key, storeId, priceCents)` | Atualiza um preço existente sem alterar itens nem histórico; não faz nada se o par não existe                                                                                                                                                                                                                                                                                         |
| `addProductPrice(name, storeId, priceCents)`   | Adiciona par loja+preço a um produto e registra em `priceHistory`; retorna `false` se o par já existe                                                                                                                                                                                                                                                                                 |
| `removeProductPrice(key, storeId)`             | Remove registro de preço de uma loja para um produto                                                                                                                                                                                                                                                                                                                                  |
| `getProductBestPrice(key)`                     | Retorna o menor preço do produto ou `null`                                                                                                                                                                                                                                                                                                                                            |
| `cleanPriceHistory(days)`                      | Remove registros de `priceHistory` mais antigos que `days` dias; retorna quantos removeu                                                                                                                                                                                                                                                                                              |
| `mergeProducts(sourceKey, targetKey)`          | Junta os preços de dois produtos, mantendo o mais recente por loja                                                                                                                                                                                                                                                                                                                    |
| `importData({ ... })`                          | Substitui todo o estado (fluxo de restore); mantém os `userTemplates` atuais se o backup não tiver esse campo                                                                                                                                                                                                                                                                         |

### Migração

- v0 → v1: renomeia "Mercado" → "Mercearia" (mantendo `cat-mercado`), insere `cat-congelados` e `cat-utilidades`
- v1 → v2: atribui `order` sequencial a itens sem o campo (por lista, preservando posição no array)
- v2 → v3: inicializa `stores` com lojas padrão e cria array vazio para `priceHistory`
- v3 → v4: insere qualquer nova loja padrão que possa estar faltando
- v4 → v5: semeia `productPrices` a partir de `priceHistory` (último preço por par produto+loja)
- v5 → v6: inicializa `userTemplates`
- v6 → v7: remove `productPrices` duplicados, mantendo o mais recente por par produto+loja

Para mudanças futuras: incrementar `STORE_VERSION` e adicionar bloco `fromVersion < N` em `migrateState`.

---

## Tipos principais (`types/index.ts`)

```ts
type Priority = 'LOW' | 'MEDIUM' | 'HIGH'

interface List {
  id: string
  name: string
  description?: string
  budget?: number // centavos (R$ × 100)
  isCompleted: boolean
  createdAt: string
  updatedAt: string
}

interface Item {
  id: string
  listId: string
  name: string
  quantity: number
  unit?: Unit // 'UN' | 'KG' | 'G' | 'L' | 'ML' | 'CX' | 'PCT'
  estimatedPrice?: number // centavos
  actualPrice?: number // centavos
  categoryId?: string
  storeId?: string
  priority: Priority
  isPurchased: boolean
  order?: number // posição na ordenação manual
  notes?: string
  createdAt: string
  updatedAt: string
}

interface Store {
  id: string
  name: string
  color?: string
  icon?: string
  isDefault: boolean
}

interface PriceRecord {
  id: string
  productName: string
  productKey: string // toLowerCase().trim() — usado como chave de lookup
  storeId: string
  price: number // centavos
  recordedAt: string
}

interface ProductPrice {
  productKey: string // normalized
  productName: string // último nome usado para exibição
  storeId: string
  price: number // centavos
  updatedAt: string
}

interface PurchaseHistory {
  id: string
  listId: string
  listName: string
  totalEstimated: number // centavos
  totalActual: number // centavos
  itemCount: number
  itemsSummary: ItemSummary[]
  completedAt: string
}
```

---

## Padrão de componentes

Todas as páginas são Client Components (`"use client"`). Nenhuma busca dados no servidor.

```
dashboard/listas/page.tsx          ← wrapper simples
  └── <ListsClient />              ← "use client", lê do useAppStore
```

Páginas com rota dinâmica (`[id]`) recebem o ID via `useParams()` e passam para o client component.

Componentes complexos têm sua UI fragmentada em subcomponentes locais dentro de `components/` específica da rota. Isso mantém o arquivo principal focado no fluxo geral de dados.

---

## Guard de hidratação e Loaders

Todo componente que lê do store usa `useMounted()`. Para evitar telas em branco durante a hidratação, usamos `<Skeleton>` no lugar de retornar `null`:

```tsx
const mounted = useMounted()

if (!mounted)
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-36" />
      {/* layout que imita a UI final */}
    </div>
  )
```

Todos os hooks (`useState`, `useMemo`, `useSensors`, etc.) devem ser declarados **antes** de qualquer `return` condicional.

---

## Zustand Selectors e Performance

Para evitar re-renders desnecessários ao derivar arrays do store, use `useShallow`:

```tsx
import { useShallow } from 'zustand/react/shallow'

// O componente só re-renderiza se os itens filtrados de fato mudarem (shallow equal)
const listItems = useAppStore(useShallow((s) => s.items.filter((i) => i.listId === listId)))
```

---

## Busca global (`components/global-search.tsx`)

Modal ativado por `Cmd+K` / `Ctrl+K`. Estado gerenciado por `useGlobalSearch` (`hooks/use-global-search.ts`), um mini-store Zustand com `{ isOpen, open, close }`. Montado em `dashboard/layout.tsx`.

Busca itens em todas as listas ativas pelo nome; resultados agrupados por lista. Clicar em um resultado ou no nome da lista navega para `/dashboard/listas/[id]`.

---

## Autocomplete de nome de item

`<ItemNameInput>` (`components/ui/item-name-input.tsx`) — input com dropdown de sugestões navegável por teclado. Props: `value`, `onChange`, `onSelect(suggestion)`, `suggestions`, `onEnter`, `autoFocus`.

`useItemSuggestions(query)` (`hooks/use-item-suggestions.ts`) — retorna até 6 `ItemSuggestion` ordenadas por prefixo primeiro. Semeia de `productPrices` (preço mais barato por produto) e enriquece com `categoryId` / `unit` dos `items`. Matches de prefixo aparecem antes de matches intermediários.

```ts
interface ItemSuggestion {
  productKey: string
  displayName: string
  categoryId?: string
  unit?: Unit
  storeId?: string
  price?: number // centavos — melhor preço conhecido
}
```

---

## Filtros e ordenação de itens (`hooks/use-list-filters.ts`)

`useListFilters({ items, categories, stores, search, filterCategory, filterStatus, sortBy })` encapsula toda a lógica de filtragem e ordenação da página de detalhe de lista. Retorna `{ filtered, storeGroups }`.

**Modos de ordenação** (`SortMode`): `'priority'` | `'name'` | `'category'` | `'store'` | `'manual'`

Em todos os modos: itens comprados sempre ficam depois dos pendentes.

Quando `sortBy === 'store'`, `storeGroups` é `[storeId | undefined, Item[]][]` — usado para renderizar itens agrupados por loja. Grupos sem loja (`undefined`) ficam por último.

---

## Estatísticas (`hooks/use-statistics.ts`)

`useStatistics(period)` computa dados agregados de compra a partir de `history`. Retorna:

- `totalSpent`, `avgPerList`, `listsCompleted`
- `categoryStats: { name, total }[]` — top 8 categorias por gasto
- `topItems: { name, count, category? }[]` — top 10 itens por quantidade
- `suggestions` — top 5 de `topItems`
- `monthlyData: { month, total }[]` — meses do período, pela data local (em `all`, os últimos 12 com compras)
- `maxCategory`, `maxMonthly` — para normalizar barras de progresso
- `hasData`, `activeLists`, `filteredHistory`

**Opções de período** (`Period`): `'last-month'` | `'last-3-months'` | `'last-6-months'` | `'this-year'` | `'all'`

---

## Alerta de preço (`lib/price-alert.ts`)

```ts
getPriceAlert(name, priceCents, currentStoreId, productPrices, stores): PriceAlert | null
```

Compara `priceCents` contra os preços de outras lojas para o mesmo produto. Retorna `null` se não houver dados suficientes para comparação (produto em menos de 2 lojas).

```ts
type PriceAlert =
  | { status: 'best' }
  | { status: 'tie'; tiedStoreNames: string[] }
  | { status: 'above'; betterStoreNames: string[]; savings: number; bestPrice: number }
```

Usado em `item-card.tsx` para exibir badges (verde = melhor preço, outline = empate, âmbar = há loja mais barata).

---

## Temas e Estilização

**Tailwind CSS v4** — sem `tailwind.config.js`. Configuração via `@theme inline` em `globals.css`.

Componentes referenciam variáveis CSS diretamente:

```tsx
className = 'bg-[var(--card)] text-[var(--foreground)] border-[var(--border)]'
```

**Dark mode:** `next-themes` com `attribute="class"`. O `<html>` precisa de `suppressHydrationWarning`.

---

## Regra de dinheiro

Todos os preços são **inteiros em centavos** no store. `R$ 9,99 → 999`.

- Store actions aceitam reais (float) e convertem internamente com `Math.round(value * 100)`
- `formatCurrency(cents)` em `src/lib/utils.ts` formata para exibição
- `<CurrencyInput>` emite centavos; na chamada ao store divida por 100: `estimatedPrice: price / 100`
- `calcEstimated(items)` e `calcActual(items)` em `lib/utils.ts` somam preços dos itens

---

## Unidades de medida

Campo `unit` do item usa o tipo `Unit = 'UN' | 'KG' | 'G' | 'L' | 'ML' | 'CX' | 'PCT'` de `lib/units.ts`.

- `normalizeUnit(raw)` — converte valores legados (texto livre) para o código tipado
- `unitAbbr(unit)` — retorna a abreviação de exibição (`'kg'`, `'L'`, etc.)

---

## Botões de ação responsivos

Ícones de editar/excluir em cards de item usam o padrão:

```
opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity
```

Mobile (`< md`): sempre visível, área de toque `h-10 w-10` (40 px).
Desktop (`≥ md`): aparece no hover. Sempre incluir `aria-label` em botões com apenas ícone.

---

## Header do detalhe da lista

No **mobile**, ações secundárias (Editar lista, Duplicar, Compartilhar) ficam em `<DropdownMenu>` (botão ⋯). Ações primárias (Modo compras, Concluir) permanecem inline. No **desktop** (`md+`), todos os botões ficam inline. Usar `<DropdownMenu>` de `@/components/ui/dropdown-menu` para novos menus overflow.

---

## Toasts

Chamar `toast(message, variant?)` de `@/hooks/use-toast` de qualquer parte da árvore. Variantes: `'default'` | `'success'` | `'destructive'`. Auto-dismiss em 3 s. `<Toaster>` está montado em `dashboard/layout.tsx`.

**Acessibilidade:** cada `Toast` tem `role="status" aria-live="polite"` (default/success) ou `role="alert" aria-live="assertive"` (destructive). `ToastViewport` tem `aria-label="Notificações"`.

---

## Diálogos de confirmação

Usar `<ConfirmDialog>` de `@/components/ui/confirm-dialog` ao invés de `window.confirm()`. Props: `open`, `onOpenChange`, `title`, `description`, `confirmLabel`, `cancelLabel`, `variant`, `onConfirm`.

---

## Ordenação manual (drag & drop)

`Item.order` é a posição manual dentro de uma lista. Selecionar "Manual" no sort dropdown exibe alças de arrasto (⠿). Usa `@dnd-kit/core` + `@dnd-kit/sortable`. `PointerSensor` com `activationConstraint: { distance: 8 }` evita conflito drag/scroll no mobile. No modo manual: pendentes sempre antes de comprados; `order` determina posição dentro de cada grupo.

**Guard de filtros:** `handleDragEnd` retorna cedo com toast destrutivo se algum filtro estiver ativo (`search`, `filterCategory !== 'all'` ou `filterStatus !== 'all'`). Arrastar com filtros ativos causaria corrupção silenciosa da ordem global.

---

## Compartilhar lista

`shareList()` em `list-detail-client.tsx` gera texto formatado (`✓`/`□` por item com qtd, unidade e preço total). Usa `navigator.share` quando disponível. Fallback: `navigator.clipboard.writeText`. `AbortError` é silenciado.

---

## PWA e Service Worker

`public/sw.js` — service worker manual (sem build plugin), compatível com Turbopack (Next.js 16).

**Estratégias de cache:**

- `/_next/static/**` e `/icons/**` → **CacheFirst** (assets estáticos; servidos do cache imediatamente)
- Navegação de página (`request.mode === 'navigate'`) → **NetworkFirst** com fallback para cache; mostra o conteúdo de `/dashboard` se offline e sem cache da página específica

**Ciclo de vida:**

- `install`: `skipWaiting()` imediato
- `activate`: remove caches antigos (mantém `listafacil-static-v2` e `listafacil-pages-v2`) e apaga dos atuais as respostas de erro guardadas por versões anteriores, depois `clients.claim()`

Só respostas com `res.ok` vão para o cache.

**Páginas abertas por clique:** a navegação dentro do app não pede o HTML da página, então `<PwaRegister>` envia a mensagem `CACHE_PAGE` a cada troca de rota e o service worker guarda aquela página. Uma página nunca aberta com internet naquele aparelho (uma lista criada offline, por exemplo) mostra o conteúdo de `/dashboard`.

**Registro:** `<PwaRegister>` (`components/pwa-register.tsx`) é um client component que chama `navigator.serviceWorker.register('/sw.js')` no `useEffect`. Montado em `dashboard/layout.tsx`. Falhas de registro são silenciosas (best-effort).

**Aviso Turbopack:** plugins como `@ducanh2912/next-pwa` injetam webpack plugins incompatíveis com Next.js 16 (Turbopack default). Manter o service worker manual (`public/sw.js`).

---

## Guard de armazenamento cheio

O `setItem` do storage Zustand captura `DOMException` com `name === 'QuotaExceededError'` e exibe toast destrutivo: _"Armazenamento cheio. Exporte um backup e limpe o histórico."_

---

## Lojas padrão (`lib/stores.ts`)

13 lojas com IDs estáveis. Lojas padrão não podem ser excluídas pela UI.

| ID                    | Nome                       |
| --------------------- | -------------------------- |
| `store-assai`         | Assaí                      |
| `store-atacadao`      | Atacadão                   |
| `store-guanabara`     | Guanabara                  |
| `store-mundial`       | Mundial                    |
| `store-prezunic`      | Prezunic                   |
| `store-carrefour`     | Carrefour                  |
| `store-ml`            | Mercado Livre              |
| `store-amazon`        | Amazon                     |
| `store-shopee`        | Shopee                     |
| `store-summer`        | Summer Supermercados       |
| `store-rede-economia` | Rede Economia              |
| `store-riosul`        | Rio Sul Supermercado       |
| `store-supermarket`   | Super Market Supermercados |

---

## Categorias padrão (`lib/categories.ts`)

12 categorias com IDs estáveis, ordenadas pelo fluxo natural de um supermercado:

| ID                | Nome               | Ícone |
| ----------------- | ------------------ | ----- |
| `cat-hortifruti`  | Hortifruti         | 🥦    |
| `cat-acougue`     | Açougue            | 🥩    |
| `cat-padaria`     | Padaria            | 🍞    |
| `cat-frios`       | Frios e Laticínios | 🧀    |
| `cat-mercado`     | Mercearia          | 🥫    |
| `cat-congelados`  | Congelados         | 🧊    |
| `cat-bebidas`     | Bebidas            | 🥤    |
| `cat-limpeza`     | Limpeza            | 🧹    |
| `cat-higiene`     | Higiene Pessoal    | 🧴    |
| `cat-utilidades`  | Utilidades         | 🏠    |
| `cat-eletronicos` | Eletrônicos        | 💻    |
| `cat-outros`      | Outros             | 📦    |

`cat-mercado` mantém o ID original para compatibilidade retroativa (era "Mercado" até v0 do store).

---

## Templates (`lib/templates.ts`)

4 templates pré-configurados com itens (nome, qty, unidade, categoryId, prioridade):

- **mercado-basico** — 28 itens essenciais do dia a dia
- **churrasco** — 12 itens para churrasco
- **faxina** — 9 produtos de limpeza doméstica
- **festa** — 7 itens para festa

Usados no fluxo de criação de nova lista para pré-popular os itens.

---

## Decisões de design notáveis

- **Frontend-only:** sem backend elimina PostgreSQL, Docker, variáveis de ambiente e setup local complexo.
- **Zustand + slices:** store decomposto em 5 slices para manutenibilidade; o tipo `AppStore` é a interseção de todos.
- **IDs estáveis em categorias e lojas padrão:** evitam duplicação ao reinicializar o store.
- **`priceHistory` vs `productPrices`:** `priceHistory` é log imutável (limitado a 1000); `productPrices` é a tabela upsert atual para lookups rápidos de melhor preço.
- **`PurchaseHistory` como snapshot imutável:** ao concluir lista, `itemsSummary` preserva nome, preços e categoria de cada item no momento da conclusão.
- **`order` opcional:** itens antigos sem o campo são tratados como `Infinity` no sort manual e recebem valores sequenciais via migração v2.
- **Sem autenticação:** app single-user, dados locais por definição.
