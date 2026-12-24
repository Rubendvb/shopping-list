# TODO — ListaFácil

Backlog de melhorias, correções e novas features levantadas na análise completa do projeto.
Ordenado por prioridade dentro de cada categoria. Marcar com `[x]` ao concluir.

---

## 🔴 Crítico — Bugs e problemas de impacto imediato

- [x] **B2** — `calcActual` soma itens não comprados  
       `lib/utils.ts` — já correto: `calcActual` já filtra `isPurchased` antes do reduce.

- [x] **B1** — Reordenação com filtros ativos produz ordem errada  
       `list-detail-client.tsx` — `handleDragEnd` bloqueia drag quando filtros estão ativos, exibindo aviso via toast.

- [x] **W2** — App não funciona offline (sem Service Worker)  
       `public/sw.js` — service worker manual com `CacheFirst` para assets estáticos (`/_next/static/`, `/icons/`) e `NetworkFirst` com fallback para páginas; registrado via `PwaRegister` no layout.

- [x] **A1** — Toasts sem `aria-live` (invisíveis para leitores de tela)  
       `components/ui/toaster.tsx` — `role="status" aria-live="polite"` nos toasts normais; `role="alert" aria-live="assertive"` nos destrutivos; `aria-label` no viewport.

- [x] **M2** — FAB de adicionar item cobre conteúdo no iOS/Android  
       `list-detail-client.tsx` — outer wrapper usa `pb-24 md:pb-6` quando o FAB está visível (não em modo compras nem lista concluída).

---

## 🟡 Alta — Features e melhorias de alto impacto

### Bugs

- [x] **B3** — Scroll pula ao deletar item (só está tratado no toggle)  
       `list-detail-client.tsx` — `savedScrollRef.current` salvo antes de chamar `storeDeleteItem`, igual ao `toggleItem`.

- [x] **B4** — Entradas de `priceHistory`/`productPrices` ficam orphan após deletar item  
       `items-slice.ts` — comportamento intencional documentado: `priceHistory` e `productPrices` são um repositório global desacoplado de itens individuais (usado pelo Comparador de Preços).

- [x] **B5** — Nome longo de lista quebra o header no mobile  
       `list-detail-client.tsx` — `min-w-0` no container `flex-1` + `truncate` no `<h1>` do header.

### Features

- [x] **F1** — Ações em lote nos itens (marcar, deletar, mover categoria)  
       `list-detail-client.tsx` + `item-card.tsx` — `selectedItems: Set<string>` + `selectionMode` estado local; botão "Selecionar" na barra de filtros; Checkbox no card em modo seleção; barra flutuante fixa no rodapé com "Todos", "Marcar", "Excluir", "Cancelar".

- [x] **F2** — Desfazer (Undo) ao deletar item  
       `use-toast.ts` + `toaster.tsx` — toast suporta `action?: { label, onClick }`; `deleteItem` salva o item em `deletedItemRef` e exibe botão "Desfazer" de 3s; clicar restaura via `addItem`.

- [x] **L3** — Botão "Marcar todos como comprado"  
       `list-detail-client.tsx` — botão "Marcar todos como comprado" abaixo da progress bar no modo compras; só aparece quando há itens pendentes.

- [x] **MC1** — Modo compras não persiste ao sair da página  
       `list-detail-client.tsx` — `useState` lazy initializer lê `sessionStorage` com chave `shopping-mode-${listId}`; `toggleShoppingMode` persiste ao alternar.

- [x] **F4** — Templates pessoais (salvar lista como template)  
       `templates.ts` + `lists-slice.ts` + `store-types.ts` + `use-app-store.ts` — `UserTemplate` no store v6 com migration; `saveListAsTemplate` + `deleteUserTemplate` actions; botão no menu ⋯ (mobile) e ícone inline (desktop) abre dialog com nome pré-preenchido; templates do usuário aparecem com ⭐ antes dos padrão no fluxo de criação.

### UX / Performance

- [x] **U1** — Filtros de lista não persistem entre navegações  
       `list-detail-client.tsx` — lazy initializers lêem `sessionStorage` com chave `listafacil:list-filters:${listId}`; `useEffect` persiste qualquer mudança nos 4 estados de filtro.

- [x] **P1** — Auditoria de `useShallow` nas páginas  
       `dashboard/page.tsx`, `historico/page.tsx`, `estatisticas/page.tsx` — `useShallow` aplicado em todos os seletores que retornam arrays (`lists`, `items`, `history`, `categories`).

- [x] **LS1** — Sem indicador de uso do localStorage na UI  
       `configuracoes/page.tsx` — lê `listafacil-storage` do `localStorage`, calcula via `Blob.size`; barra de progresso colorida (verde/laranja/vermelho) + alerta textual acima de 4 MB.

### Histórico e Estatísticas

- [x] **E1** — Gráfico mensal ignora o filtro de período selecionado  
       `use-statistics.ts` — `getPeriodCutoff` exportado; `getMonthsInPeriod` gera meses dinamicamente; períodos definidos mostram todos os meses do intervalo (com R$ 0); `all` exibe últimos 12 meses com dados.

- [x] **E2** — Histórico sem busca ou filtro de período  
       `historico/page.tsx` — campo de busca por nome da lista + filtro de período reutilizando `periodOptions`/`getPeriodCutoff` das Estatísticas; estado vazio específico para "sem resultados".

- [x] **E3** — Sem opção de deletar entrada do histórico  
       `historico/page.tsx` + `lists-slice.ts` — `deleteHistory(id)` no slice; botão de lixeira com `cursor-pointer` em cada card (visível no mobile, hover no desktop via `group`); `ConfirmDialog` com nome da entrada; toast de confirmação.

### Comparador de Preços

- [x] **C1** — Comparador não exibe tendência de preço ao longo do tempo  
       `prices-client.tsx` — chevron por produto expande seção "Tendência de preço"; `SparkLine` SVG inline com polyline + dot (verde=queda, vermelho=alta); filtra últimos 10 registros de `priceHistory` por `productKey + storeId`; "sem histórico" quando < 2 pontos.

### Busca Global

- [x] **S1** — Busca global não alcança listas concluídas  
       `global-search.tsx` — toggle pill "Concluídas" no header dos resultados; seção separada com divider "Listas concluídas" + `opacity-70`; atalho textual quando zero resultados e o toggle ainda está off; `aria-pressed` no botão.

### Acessibilidade

- [x] **A2** — `ConfirmDialog` sem `aria-describedby` ligando ao texto de descrição  
       `components/ui/confirm-dialog.tsx` — `AlertDialog.Description` sempre renderizado; quando `description` ausente usa `sr-only` para suprimir warning do Radix sem prejudicar leitores de tela.

- [x] **A3** — Badges de prioridade diferenciados só por cor (sem ícone/texto)  
       `item-card.tsx` — `priorityLabel` atualizado para `↑ Alta`, `— Média`, `↓ Baixa`; símbolo e texto juntos garantem leitura acessível sem depender só de cor.

---

## 🟢 Médio — Melhorias incrementais

### Features

- [x] **F3** — Campo de nota rápida no `MarkPurchasedDialog` (modo compras)  
       `mark-purchased-dialog.tsx` — `<Input>` opcional para `notes` pré-preenchido com nota atual; `handleConfirm`/`handleSkip` passam `notes.trim() || undefined` para `onConfirm`; `handleMarkPurchasedConfirm` em `list-detail-client.tsx` repassa via `updateItem`.

- [x] **F5** — Exportar lista para impressão (CSS `@media print`)  
       `globals.css` — `@media print` oculta `aside`, `.fixed`, libera overflow do app shell; `list-detail-client.tsx` — botão `Printer` no menu ⋯ e inline desktop; `print:hidden` nos filtros, budget card, forms e ações; `hidden print:flex` com resumo de itens/total.

- [x] **F7** — Estatística de economia acumulada pelo Comparador  
       `use-statistics.ts` — agrupa `priceHistory` por `productKey` em Map; para cada item comprado com `actualPrice`, filtra registros até `completedAt`, pega `Math.min` e acumula diferença positiva × quantidade; `totalSavings` exposto em `StatisticsResult`; card verde com `TrendingDown` em `estatisticas/page.tsx` (visível só quando > 0).

- [x] **L1** — "Adicionar todos os sugeridos" nas Estatísticas  
       `estatisticas/page.tsx` — botão "Adicionar todos" no header do card de Sugestões; dialog com `Select` de lista-destino; loop de `addItem` contando adicionados vs duplicados; toast contextual com resumo do resultado.

- [x] **L2** — Opção de limpar preços ao duplicar lista  
       `lists-slice.ts` — `duplicateList(id, clearPrices = false)` zera `estimatedPrice` quando `clearPrices=true`; `lists-client.tsx` — `handleDuplicateList` abre dialog com `Checkbox` "Limpar preços" antes de confirmar.

### Mobile

- [x] **M1** — Swipe-to-delete em itens no mobile  
       `item-card.tsx` — implementar com `onTouchStart/onTouchMove/onTouchEnd`; swipe left revela botão "Deletar" em vermelho.

- [x] **M3** — `EditItemDialog` muito alto no mobile (9 campos)  
       Criar variante `Sheet` (bottom drawer) para mobile (`< md`); manter `Dialog` no desktop.

### Performance

- [x] **P2** — `useStatistics` não usa `useShallow` no seletor de `history`  
       `use-statistics.ts` — `const history = useAppStore(useShallow(s => s.history))`.

- [x] **P3** — `priceStatusMap` recalcula `getPriceAlert` para todos os itens a cada render  
       `list-detail-client.tsx` — mover cálculo do alert para dentro do `ItemCard` (já é `React.memo`); só recalcula quando as props do item mudam.

- [x] **P5** — Sem `useDeferredValue` na busca do Comparador  
       `prices-client.tsx` — `const deferredSearch = useDeferredValue(search)` para não bloquear o input.

- [x] **Testes** — Cobertura de testes para features implementadas  
       `prices-slice.test.ts` — `cleanPriceHistory`; `use-share-list.test.ts` — share/clipboard paths e formato de texto; `emoji-color-picker.test.tsx` — render, aria-pressed, callbacks, preview; `mark-purchased-dialog.test.tsx` — corrigido asserções com 3º argumento `notes`.

### Store / Arquitetura

- [x] **Z3** — `priceHistory` não tem limpeza automática (cap de 500 pode encher rápido)  
       `configuracoes/page.tsx` + `prices-slice.ts` + `helpers.ts` — `cleanPriceHistory(days)` no slice; cap aumentado para 1000; card "Histórico de Preços" com mini barra de uso, Select de período (30/60/90/180 dias) e preview da quantidade a remover.

- [x] **Z4** — Versão do schema não aparece na UI nem no backup exportado  
       `configuracoes/page.tsx` + `use-app-store.ts` — `STORE_VERSION = 6` exportado; exibido no header do card como "Schema v6"; incluído no JSON exportado como `schemaVersion`; warning toast na importação quando `schemaVersion > STORE_VERSION`.

### Refatoração

- [x] **R1** — `list-detail-client.tsx` com 500+ linhas  
       `hooks/use-list-actions.ts` (toggle, delete, complete, duplicate, template, selection batch, print); `components/item-list.tsx` (DndContext + cards + store groups); `list-detail-client.tsx` reduzido de ~909 para ~330 linhas.

- [x] **R4** — Emoji pickers duplicados em Stores e Categories  
       `components/ui/emoji-color-picker.tsx` com props `emoji`, `color`, `emojiOptions`, `previewName`; substituído em `stores-client.tsx` e `categories-client.tsx`.

- [x] **R2** — `shareList` inline no client component  
       `hooks/use-share-list.ts` — `useShareList(list, listItems, { sortBy, categories })` retorna `shareList`; preserva Web Share API + clipboard fallback.

### Drag & Drop

- [x] **D1** — Sem indicador visual de zona de drop durante drag  
       `item-list.tsx` — `DragGhostCard` em `DragOverlay` com `opacity-50 rotate-1 shadow-2xl ring-2`; item original durante drag reduzido a `opacity-30` como placeholder.

- [x] **D2** — `DndContext` ativo mesmo fora do modo manual  
       `item-list.tsx` — `DndContext` + `SortableContext` só renderizam quando `isDraggable === true`; outros modos renderizam lista simples sem overhead de DnD.

### Acessibilidade

- [x] **A4** — Verificar gerenciamento de foco ao abrir dialogs  
       `lists-client.tsx` — `onOpenAutoFocus` + `useRef` no Input de nome para sobrepor foco padrão do Radix (que ia para o SelectTrigger do template); `autoFocus` adicionado em `add-item-form.tsx` (mobile dialog), `stores-client.tsx`, `categories-client.tsx`, `prices-client.tsx` (edit price + new product).

### Visual / Microinterações

- [x] **U3** — Celebração ao marcar todos os itens como comprado  
       `list-detail-client.tsx` — banner verde com `Trophy` + botão "Concluir" aparece quando `purchased === listItems.length && listItems.length > 0 && !list.isCompleted`; `role="status" aria-live="polite"`; `animate-in slide-in-from-bottom-2`.

- [x] **U6** — Empty state do Comparador sem orientação para novos usuários  
       `prices-client.tsx` — empty state com 3 passos ilustrados (ShoppingCart → Tag → BarChart2), CTAs "Ver listas" + "Adicionar manualmente".

- [x] **V1** — Sem animação de entrada ao adicionar item  
       `item-card.tsx` — `animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none` no `Card`.

- [x] **U4** — Ordenação padrão não persiste por lista  
       `list-detail-client.tsx` — `sortBy` lido e escrito em `localStorage` com chave `listafacil:sort:${listId}`; filtros temporários (search, category, status) continuam em `sessionStorage`.

### PWA

- [x] **W1** — Manifest sem `screenshots` para install prompt  
       `app/manifest.ts` — array `screenshots` com mobile (540×720, `form_factor: narrow`) e desktop (1280×720, `form_factor: wide`); imagens geradas em `public/screenshots/`.

### Outros

- [x] **S4** — Busca não ignora acentos (ex: "cafe" não encontra "café")  
       `lib/utils.ts` — `normalizeText()` com `NFD` + `\p{Diacritic}`; aplicado em `use-list-filters.ts`, `global-search.tsx`, `historico/page.tsx`, `prices-client.tsx` e `use-item-suggestions.ts`. `productKey` do store não alterado.

- [x] **B6** — Inputs de texto sem `maxLength`  
       Adicionar `maxLength={100}` em nomes; `maxLength={500}` em `notes`.

- [x] **B7** — `completeList` aceita lista sem itens  
       `list-detail-client.tsx` — desabilitar botão "Concluir" se `listItems.length === 0`.

- [x] **S2** — Autocomplete não lida com variações de nome do mesmo produto  
       `prices-client.tsx` — botão "Mesclar produtos" para unificar dois `productKey`s.

- [x] **S3** — Autocomplete não prioriza itens comprados recentemente  
       `use-item-suggestions.ts` — boost de itens com `recordedAt` nos últimos 30 dias no ranking de sugestões.

- [x] **MC2** — Modo compras sem atalho de teclado  
       `list-detail-client.tsx` — atalho `S` (ou `Ctrl+Shift+S`) para toggle do shopping mode via `keydown` listener.

- [x] **LS3** — Dados persistidos sem compressão (pode chegar a 3MB+)  
       `use-app-store.ts` — avaliar `lz-string` no `setItem`/`getItem` do storage Zustand (redução ~60%). _(avaliado — não implementado: ganho marginal vs. complexidade adicionada)_

- [x] **P4** — `getProductBestPrice` percorre array inteiro a cada consulta  
       `prices-slice.ts` ou `use-item-suggestions.ts` — manter `Map<productKey, ProductPrice>` como índice derivado para lookups O(1).

- [x] **U2** — Autocomplete não avisa quando preço digitado está acima do histórico  
       `add-item-form.tsx` — quando `price > suggestion.price * 1.2`, mostrar aviso inline de referência de preço (estender `PriceAlertBanner` para o form de adição).

- [x] **C2** — Comparador sem filtro por categoria  
       `prices-client.tsx` — filtro dropdown por categoria no topo (cruzar `productKey` com categorias dos itens que geraram os preços).

- [x] **R3** — `ConfirmDialog` requer gerenciar `open` state manualmente  
       Extrair hook `useConfirm()` que retorna `{ confirm, ConfirmDialog }` com API `await confirm({ title, description })`.

- [x] **M4** — Tap targets dos botões de ação podem ser menores que 44px efetivos  
       `item-card.tsx` — adicionar `touch-action: manipulation` e garantir `h-10 w-10 flex items-center justify-center` explícito.

- [x] **V3** — Badge de loja no item card não usa `store.color`  
       `item-card.tsx` — aplicar `style={{ backgroundColor: store.color + '33' }}` no badge da loja.

- [x] **V2** — Progress bar do orçamento sem animação na primeira renderização  
       `budget-card.tsx` — iniciar `width: 0%` e animar para o valor real após mount via `useEffect`.
