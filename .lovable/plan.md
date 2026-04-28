## Reestruturação completa do módulo "Inteligência Artificial"

Este plano implementa a nova arquitetura do menu IA do ScD Connect, com submenu dinâmico de agentes, design premium fintech, criação assistida por IA, exportações multi-formato (Word/PDF/TXT/MD) e ajustes de modelo padrão.

### 1. Sidebar — Submenu dinâmico de agentes

Em `src/components/layout/AppSidebar.tsx`:

- Remover o item `Assistente de IA` (`/ia/assistente`) do grupo "Inteligência Artificial".
- Reordenar para: **Agentes de IA** → **Pesquisa Jurisprudencial** (como um agente dentro do menu agentes de IA) → demais agentes dinâmicos → **RotaDoc**.
- Estender a tipagem `NavSection` para permitir `dynamicChildren?: 'agents'`.
- No grupo "Inteligência Artificial", quando expandido, carregar `intranet_agents WHERE is_active = true` via React Query + Realtime subscription. Renderizar cada agente como subitem com `emoji + nome` linkando para `/ia/agentes/:id`.
- Adicionar botão `+` ao lado do header "Agentes de IA" (visível só para admin) que dispara o evento global `open-create-agent` (CustomEvent) — escutado pela página `/ia/agentes` ou abre o dialog inline via Portal.
- Em `App.tsx`, manter rota `/ia/assistente` apenas como redirect para `/ia/agentes` (compatibilidade) e remover o import direto opcional.

### 2. Design premium fintech do menu IA

Aplicar ajustes locais (sem trocar tema global):

- Ícone do grupo "Inteligência Artificial" = `Sparkles` (já temos), com gradiente sutil roxo (`#7c3aed`) no estado ativo.
- Item ativo do submenu IA: borda esquerda 2px `#7c3aed`, gradiente `from-purple-600/20 to-transparent`.
- Hover dos cards de agente em `/ia/agentes`: `translateY(-2px)`, `border-purple-500/30`, `shadow-purple-500/15`.
- Tipografia de seção: `text-[10px] font-bold tracking-[0.08em] uppercase opacity-40`.
- Animação de expansão de submenu via `framer-motion` (fade + height).

### 3. Página `/ia/agentes` (refatorar `AgentesIA.tsx`)

- Layout em grid 3/2/1 (já existe), redesenhado com glassmorphism.
- **Tabs de categoria** acima do grid: `[Todos] [Jurídico] [Trabalhista] [Criminal] [Previdenciário] [Civil] [Outros]` derivadas do campo `category`.
- Card: emoji 64px com fundo glass, nome, objetivo (2 linhas), badges Público/Privado, botão "💬 Conversar", menu `⋮` (admin) com Editar/Desativar/Excluir.
- Botão "Novo agente" continua no topo. Escuta também `window.addEventListener('open-create-agent')` para abrir via sidebar.

### 4. CreateAgentDialog — Geração de instructions com IA

No dialog de criação/edição:

- Adicionar botão `✨ Gerar instruções com IA` ao lado do textarea `system_prompt`.
- Requer `name` + `description` (objective) preenchidos.
- Chama edge function `generate-agent-instructions` que streama via SSE; texto preenche o campo com efeito digitação.
- Ajustar `MODELS` para incluir `claude-sonnet-4-20250514` (Recomendado), `claude-haiku-4-5-20251001` (Rápido) + Gemini Flash/Pro existentes.
- Default de novos agentes: `claude-sonnet-4-20250514`.

### 5. Página `/ia/agentes/:agentId` (refatorar `AgenteChat.tsx`)

- Manter sidebar de conversas + área de chat existentes.
- **Toolbar de ações por mensagem do assistente** (sempre visível, não só hover):
`[Copiar] [Word] [PDF] [TXT] [Markdown] [Favoritar]`
- Implementações client-side:
  - **Copiar** → `navigator.clipboard.writeText` + toast.
  - **Word (.docx)** → `docx` lib com cabeçalho ScD Connect, margens ABNT (sup/inf 1440 dxa, esq 1701 dxa, dir 1440 dxa), parser markdown→docx (H1/H2, bold, italic, listas).
  - **PDF (.pdf)** → `jsPDF` com barra roxa institucional `#7c3aed`, título do agente, data PT-BR, conteúdo paginado.
  - **TXT (.txt)** e **MD (.md)** → Blob simples com cabeçalho/rodapé.
  - **Favoritar** → insert em `agent_message_favorites` com `notes` opcional via prompt.
- Cursor `▋` piscando ao final da resposta em streaming.
- Botão de input Enviar ↔ ✕ (cancelar) já existe, manter.

### 6. Edge Functions

**Nova:** `supabase/functions/generate-agent-instructions/index.ts`

- POST `{ name, objective, category }`, exige JWT.
- Usa `ANTHROPIC_API_KEY` direto (Claude Sonnet 4) com `stream: true`, transformando o stream Anthropic em SSE compatível com nosso parser frontend (delta no formato `choices[0].delta.content`).

**Ajustar:** `supabase/functions/chat-with-agent/index.ts`

- Detectar quando `agent.model` começa com `claude-` → rotear para Anthropic API (com `ANTHROPIC_API_KEY`) em vez de Lovable AI Gateway, transformando o stream para o mesmo formato SSE que o frontend já consome.
- Manter Lovable AI para modelos Gemini.
- Pesquisa Jurisprudencial: NÃO tocada (rota e edge function dela ficam intactas).

### 7. Banco de dados (migration)

```sql
-- Adicionar colunas necessárias
ALTER TABLE intranet_agents
  ADD COLUMN IF NOT EXISTS category text DEFAULT 'Jurídico';

-- Tabela de favoritos por mensagem
CREATE TABLE IF NOT EXISTS agent_message_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  conversation_id uuid REFERENCES intranet_agent_conversations(id) ON DELETE CASCADE NOT NULL,
  message_id uuid,
  agent_id uuid REFERENCES intranet_agents(id) ON DELETE SET NULL,
  agent_name text,
  content text NOT NULL,
  notes text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE agent_message_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users_own_agent_favorites" ON agent_message_favorites
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Realtime para sidebar dinâmico
ALTER PUBLICATION supabase_realtime ADD TABLE intranet_agents;
```

Seed dos 5 agentes ScD (TEA, Trabalhista, Previdenciário, Redator de Peças, Civil) com `model = claude-sonnet-4-20250514` será inserido via insert tool, idempotente (`ON CONFLICT (name) DO NOTHING` se houver unique; senão checagem antes do insert).

### 8. Dependências

Instalar: `docx`, `jspdf`, `framer-motion` (jspdf e date-fns/react-markdown/remark-gfm já estão no projeto da Fase 2). Confirmar com `package.json` antes.

### 9. Regras críticas respeitadas

- **Pesquisa Jurisprudencial intocada** (rota, edge function, modelo, layout).
- **AssistenteIA.tsx removido do menu** — manter o arquivo no repo por segurança (rota `/ia/assistente` redireciona para `/ia/agentes`) ou deletar; recomendo deletar para ficar limpo.
- Streaming SSE usa o mesmo parser de `src/lib/ai-client.ts`.
- Export Word/PDF 100% client-side.
- `ANTHROPIC_API_KEY` já está configurada.

### Arquivos afetados

**Novos:**

- `supabase/functions/generate-agent-instructions/index.ts`
- `src/components/ia/MessageActions.tsx` (toolbar export)
- `src/lib/markdown-to-docx.ts` (parser markdown → docx)
- `src/lib/agent-export.ts` (helpers PDF/TXT/MD)
- migration SQL

**Editados:**

- `src/components/layout/AppSidebar.tsx`
- `src/pages/ia/AgentesIA.tsx`
- `src/pages/ia/AgenteChat.tsx`
- `src/App.tsx` (remover/redirecionar rota assistente)
- `supabase/functions/chat-with-agent/index.ts`
- `package.json` (deps)

**Removido:**

- `src/pages/ia/AssistenteIA.tsx` (após confirmar redirect funciona)