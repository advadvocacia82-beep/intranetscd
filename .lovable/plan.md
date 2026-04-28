## Goals
1. Corrigir erro 400 da Pesquisa Jurisprudencial (Perplexity)
2. Redesign completo do chat de agentes (`AgenteChat.tsx`) com sidebar colapsável, bolhas estilizadas, markdown rico e cursor de streaming
3. Componente global `AgentMessageActions` (Copiar / PDF / Word) reutilizado por TODOS os agentes
4. Garantir que novos agentes herdam ações automaticamente

## Diagnóstico do erro 400 (Perplexity)

O modelo salvo no banco é `perplexity/llama-3.1-sonar-large-128k-online`. **A Perplexity descontinuou esse ID em 2025.** Os modelos válidos hoje são: `sonar`, `sonar-pro`, `sonar-reasoning`, `sonar-reasoning-pro`, `sonar-deep-research`. Por isso o endpoint retorna 400.

Correção: mapear na edge function qualquer `llama-3.1-sonar-*` (legacy) → `sonar-pro`, e atualizar o seletor de modelos em `AgentesIA.tsx` + atualizar agentes existentes via SQL.

## Mudanças

### 1. Edge function `chat-with-agent`
- No bloco Perplexity, normalizar o model: se começar com `llama-3.1-sonar-large` → `sonar-pro`, se `llama-3.1-sonar-small` → `sonar`. Qualquer outro nome é repassado.
- Adicionar `max_tokens: 2048` no body.
- Logar o model final enviado e o status/body em caso de erro (já existe — só completar com mensagem mais clara).
- Manter SSE direto (Perplexity já é OpenAI-compatible, não precisa de conversor).

### 2. Atualizar `MODELS` em `src/pages/ia/AgentesIA.tsx`
Substituir os IDs Perplexity por:
- `perplexity/sonar-pro` — "Perplexity Sonar Pro (busca web)"
- `perplexity/sonar` — "Perplexity Sonar (rápido)"

### 3. Migration SQL
```sql
UPDATE intranet_agents
SET model = 'perplexity/sonar-pro'
WHERE model LIKE 'perplexity/llama%';
```

### 4. Novo componente global `src/components/ia/AgentMessageActions.tsx`
Substitui o atual `MessageActions` (que mistura favorito + exports). O novo é minimalista — só **Copiar / PDF / Word** — sempre visível, herdado por qualquer chat de agente.

```
[Copiar] [Exportar PDF] [Exportar Word]
```
- Copiar: clipboard + ícone vira ✓ por 2s
- PDF: client-side com `jspdf` — cabeçalho roxo `#7c3aed`, nome do agente, data pt-BR, rodapé ScD Connect
- Word: client-side com `docx` — margens ABNT (sup/inf 25mm = 1418 twips, esq 30mm = 1701, dir 20mm = 1134), título roxo, parser markdown linha-a-linha (H1/H2/H3 + parágrafo)

Estilo da barra: `border-top` 0.5px, `gap-1.5`, botões `text-[11px]`, `bg-muted/60`, `border` sutil, sempre visível.

Manter o componente antigo `MessageActions` apenas se for usado em outros lugares — o `AgenteChat` passa a usar **só** o novo.

### 5. Redesign de `src/pages/ia/AgenteChat.tsx`

**Header** (topo do chat):
```
[← voltar] [emoji-bg colorido] Nome do agente · descrição     [Badge modelo] [+ Nova] [☰ Histórico]
```
Botão ☰ alterna a sidebar (colapsa/expande).

**Sidebar (240px, colapsável)**:
- `bg-muted/30`, `border-r`
- Botão "+ Nova conversa" fixo no topo
- Lista de conversas ordenada por `updated_at DESC`
- Título = primeiros 40 chars da primeira mensagem do usuário (calcular ao salvar; já existe lógica em `ensureConversation` — ajustar para 40 chars)
- Hover revela 🗑️ com confirmação (`window.confirm`)
- Botão de colapsar embaixo do header

**Mensagens**:
- Container `flex flex-col gap-3 max-w-3xl mx-auto`
- Bolha user: `self-end bg-violet-600 text-white rounded-[16px_16px_4px_16px] px-3.5 py-2.5 max-w-[75%] text-sm`
- Bolha agente: `self-start bg-muted border border-border/60 rounded-[16px_16px_16px_4px] px-3.5 py-3 max-w-[80%] text-sm`
- Markdown via `react-markdown` + `remark-gfm` com componentes customizados:
  - `h1/h2/h3` — font-medium, mb-2
  - `p` — mb-2 leading-relaxed
  - `ul/ol` — pl-5 mb-2
  - `code` inline — `bg-background px-1.5 py-0.5 rounded text-[13px]`
  - `pre` — `bg-background p-3 rounded-lg overflow-x-auto`
  - `table` / `th` / `td` — bordas 0.5px
  - `blockquote` — `border-l-2 border-violet-600 pl-3 text-muted-foreground`
- Cursor piscando durante streaming na última bolha do agente: `<span className="inline-block w-1.5 h-4 bg-current ml-0.5 animate-pulse" />`
- Barra `<AgentMessageActions />` aparece **sempre** abaixo de cada resposta do agente (inclusive depois do streaming terminar)

**Input** (rodapé):
- Textarea autoresize 44px → 160px, `rounded-xl border-border/60 px-3.5 py-2.5 text-sm`
- Enter envia, Shift+Enter quebra linha
- Botão à direita: ícone `Send` quando idle, `X` (cancelar) quando `isStreaming`
- Disabled quando `!input.trim() && !isStreaming`

### 6. Dependências
Verificar `package.json`. `jspdf`, `docx`, `react-markdown` já existem. Adicionar:
- `remark-gfm`
- `date-fns` (já existe no projeto)

## Arquivos afetados
- `supabase/functions/chat-with-agent/index.ts` — fix Perplexity
- `src/pages/ia/AgentesIA.tsx` — atualizar MODELS
- Migration SQL — atualizar `intranet_agents.model` legados
- `src/components/ia/AgentMessageActions.tsx` — **novo**, global
- `src/pages/ia/AgenteChat.tsx` — redesign completo, usa o novo componente
- `package.json` — adicionar `remark-gfm`

## Notas
- A edge function da **Pesquisa Jurisprudencial** tem rota separada (`/ia/jurisprudencia`) — esse arquivo NÃO é alterado, conforme regra. A correção do Perplexity beneficia agentes que usam o modelo via `chat-with-agent`.
- `AgentMessageActions` é o **único** local onde se implementa export — qualquer agente futuro herda sem código extra.
