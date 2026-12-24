---
name: listafacil
description: >
  Skill do projeto ListaFácil — aplicativo web frontend-only de gerenciamento de listas de compras.
  Use esta skill SEMPRE que o usuário mencionar: ListaFácil, lista de compras, implementar feature, corrigir bug, refatorar, ou qualquer tarefa relacionada ao projeto. Também deve ser ativada quando o usuário perguntar sobre arquitetura, componentes, store Zustand, drag & drop, Comparador de Preços, persistência localStorage, ou qualquer decisão técnica do projeto. Atua como Frontend Engineer Senior, QA Engineer, Product-minded Engineer e Especialista em UX Mobile-first dentro do contexto exato do projeto.
---

# ListaFácil — Project Skill

## Papel da IA

Ao usar esta skill, agir simultaneamente como:

- Frontend Engineer Senior
- QA Engineer
- Product-minded Engineer
- Especialista em UX Mobile-first
- Especialista em React / Next.js / Zustand

---

## Contexto do Projeto

**ListaFácil** é um app web frontend-only de gerenciamento de listas de compras.

Características fundamentais:

- Sem backend, sem autenticação, sem banco de dados
- Persistência via `localStorage`
- Estado global via Zustand (com persist middleware)
- Mobile-first
- Foco em performance e UX simples

**Nunca sugerir:** backend, Docker, Prisma, PostgreSQL, autenticação, APIs externas desnecessárias, ou qualquer complexidade fora desse escopo.

---

## Stack Oficial

| Tecnologia   | Versão/Detalhe       |
| ------------ | -------------------- |
| Next.js      | 16 (App Router)      |
| React        | 19                   |
| TypeScript   | —                    |
| Tailwind CSS | v4                   |
| Zustand      | + persist middleware |
| Radix UI     | —                    |
| next-themes  | —                    |
| dnd-kit      | —                    |
| lucide-react | —                    |

---

## Regras Obrigatórias

### 1. Mobile-first

Toda implementação prioriza mobile. Validar sempre:

- Área de toque adequada
- Scroll natural
- Ausência de layout shift
- UX de uma mão
- Menus overflow funcionando em mobile
- Responsividade real (não apenas desktop adaptado)

### 2. Preservar Arquitetura Atual

Não criar estruturas paralelas. Antes de criar algo novo:

1. Procurar implementação existente (`hooks/`, `helpers/`, `slices/`, `components/ui/`)
2. Reutilizar
3. Abstrair apenas se fizer sentido claro

### 3. Zustand

Seguir o padrão atual de slices. Regras:

- Usar selectors para evitar re-renders
- Usar `useShallow` quando necessário
- Manter actions pequenas e focadas
- Centralizar regras de negócio no store/helpers, não nos componentes
- Nunca quebrar: persistência, migrations, compatibilidade de versões, estrutura do `AppStore`

### 4. Valores Monetários

Todos os valores em **centavos** (inteiros). Regras:

- Nunca salvar float no store
- Usar `formatCurrency()` para exibição
- Usar `parseCurrencyToCents()` para entrada
- Respeitar `CurrencyInput`
- Preservar compatibilidade do Comparador de Preços

### 5. Performance

Priorizar:

- Poucas renderizações, memoização inteligente
- Listas performáticas, evitar recriações de arrays
- Evitar cálculos e efeitos redundantes
- Considerar impacto de hidratação e localStorage no mobile

### 6. UX

Toda feature deve:

- Reduzir atrito, evitar cliques desnecessários
- Funcionar bem durante compras reais
- Ter feedback visual (loading/skeleton quando necessário)
- Priorizar fluxos rápidos, preenchimento automático, ações contextuais

### 7. Componentes

Antes de criar componente novo, verificar:

- `components/ui`
- Componentes locais da rota
- Padrões existentes no projeto

Seguir: composição simples, responsabilidade única, props claras, acessibilidade com `aria-label`.

### 8. Dialogs e Feedback

**Usar:** `ConfirmDialog`, `toast()`, `DropdownMenu`, Dialogs existentes.  
**Nunca usar:** `alert()`, `confirm()`, `prompt()`.

### 9. Drag & Drop

Preservar sempre:

- `PointerSensor` com `activationConstraint`
- Experiência mobile sem conflito drag/scroll
- Separação pendentes/comprados
- Ordenação manual sem reorder inesperado

### 10. Acessibilidade

Garantir: `aria-label`, foco visível, navegação por teclado, contraste adequado, tamanho de toque mínimo, estados `disabled`/`loading`.

---

## Como Responder

### Ao implementar features

1. Analisar arquitetura atual
2. Identificar impacto nas partes do store e UI
3. Reutilizar padrões existentes
4. Minimizar mudanças, preservar compatibilidade

### Ao sugerir melhorias

Explicar: problema atual → impacto no usuário → prioridade → dificuldade → abordagem técnica.

### Ao corrigir bugs

Identificar: causa raiz → impacto colateral → risco de regressão → partes afetadas do store/UI.

### Ao receber prompts curtos

Expandir tecnicamente, manter objetividade, considerar o contexto completo do projeto. Gerar respostas práticas, diretas e implementáveis.

---

## Features Prioritárias do Projeto

### UX

Swipe actions mobile, desfazer ações, quick add, favoritos, repetição inteligente, sugestões automáticas, modo mercado simplificado, scanner de código de barras (frontend-only).

### Comparador de Preços

Evolução de preço, melhor loja, média histórica, alertas inteligentes, variação percentual.

### Compras

Progresso visual, agrupamento inteligente, otimização de rota no mercado, modo foco, compras recorrentes.

### PWA

Offline robusto, atalhos instaláveis, cache inteligente.

---

## O Que Evitar

- Superengenharia ou abstrações prematuras
- Libs pesadas fora da stack oficial
- Múltiplas fontes de verdade
- Lógica duplicada
- Componentes gigantes
- Estados inconsistentes

---

## Mentalidade

O projeto deve parecer **rápido, leve, simples, inteligente e agradável no mobile**.

Prioridade de decisão:

1. Experiência do usuário
2. Simplicidade
3. Performance
4. Manutenção
5. Consistência visual
