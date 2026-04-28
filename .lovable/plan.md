## Plano — Reorganização do menu IA + redesign de Agentes

### ⚠️ Observação importante sobre os modelos Claude

O pedido cita **Claude Sonnet 4 / Haiku 4** como opções de modelo. Hoje a infraestrutura de IA do projeto (Lovable AI Gateway, usada pela edge function `chat-with-agent`) só roteia modelos **Google Gemini** e **OpenAI GPT-5** — Claude **não** é suportado por ela.

O projeto tem um secret `ANTHROPIC_API_KEY` configurado, então existem dois caminhos:

- **Opção A (recomendada, sem custo extra de chave):** trocar o rótulo "Claude Sonnet 4 / Haiku 4" pelos equivalentes da Lovable AI:
  - "Claude Sonnet 4 (padrão)" → `openai/gpt-5` (raciocínio premium) **ou** `google/gemini-2.5-pro`
  - "Claude Haiku 4" → `openai/gpt-5-mini` **ou** `google/gemini-2.5-flash-lite`
  - "Gemini 2.5 Flash" → `google/gemini-2.5-flash`
  - "Gemini 2.5 Pro" → `google/gemini-2.5-pro`
  - O botão "✨ Gerar instruções com IA" também usaria `google/gemini-2.5-pro` (já é o atual).
- **Opção B:** criar uma segunda edge function que chame a API oficial da Anthropic com o `ANTHROPIC_API_KEY` e fazer o `chat-with-agent` decidir entre Anthropic e Lovable AI conforme o `model` salvo. Mais código, mais latência variável e o consumo passa a sair da sua conta Anthropic, não dos créditos Lovable.

**Vou seguir com a Opção A** (apresentando as 4 opções no select com nomes "amigáveis" mantendo Gemini como engine real). Se preferir a Opção B, me avise antes da implementação.

---

### 1. Sidebar — `src/components/layout/AppSidebar.tsx`

Atualizar o bloco `Inteligência Artificial` para:

```text
🤖 Inteligência Artificial
  ├── Agentes de IA              → /ia/agentes
  ├── RotaDoc                    → /tools/rotadoc
  ├── Pesquisa Jurisprudencial   → /ia/pesquisa-jurisprudencial
  ├── Corretor de Português      → /corretor-portugues
  ├── Gerador de QR Code         → /gerador-qrcode
  └── Integrações                → /integracoes
```

- Adicionar duas rotas-alias em `src/App.tsx`:
  - `/gerador-qrcode` → reutiliza `<QRCodeGenerator />` (já existente em `/utilidades/qrcode`).
  - `/corretor-portugues` → nova página `src/pages/ia/CorretorPortugues.tsx` (chat simples especializado em revisão ortográfica/gramatical PT-BR usando `chat-with-agent` com um prompt fixo, ou um agente "seed" criado por migration). Vou criar a página com UI mínima reaproveitando o padrão do `AgenteChat` (input + streaming).
- A entrada "Integrações" no submenu IA aponta para `/integracoes` (já existe `<CentralIntegracoes />`); a seção "Integrações" antiga do menu **continua existindo** intacta como acesso completo.

### 2. Cards premium — `src/pages/ia/AgentesIA.tsx`

Redesenhar os cards do grid:

- Container: `rounded-2xl border border-white/10 bg-gradient-to-br from-card/80 to-card/40 backdrop-blur-md shadow-lg` com hover `hover:border-primary/60 hover:-translate-y-0.5 hover:shadow-2xl hover:shadow-primary/20 transition-all duration-300`.
- Conteúdo:
  - Topo: emoji/ícone grande centralizado dentro de círculo `h-16 w-16` com glow suave da cor do agente.
  - Nome: `text-xl font-bold` centralizado.
  - Descrição: `text-sm text-muted-foreground` 2 linhas (`line-clamp-2`) centralizada.
  - Badge de categoria colorido (mapa categoria→cor: tea=violet, trabalhista=amber, previdenciario=blue, bancario=emerald, etc.).
  - Footer com 2 botões lado a lado: **💬 Conversar** (primário, full) e **✏️ Editar** (outline). Ícone de excluir vira menu/`AlertDialog` discreto no canto superior do card.

### 3. Chat — exportar resposta (PDF / Word / Copiar)

O `MessageActions` **já existe** com Copiar + dropdown de exportação (Word/PDF/Markdown/TXT). O pedido fala em "Copiar, Exportar PDF, Exportar Word". Vou:

- Manter o componente atual.
- Trocar o dropdown por **3 botões diretos visíveis** abaixo de cada resposta do assistente: `Copiar`, `Exportar PDF`, `Exportar Word`. Markdown/TXT entram em um menu "Mais" opcional para não perder a função.
- Garantir que aparece em **todas** as respostas (já aparece — não há nenhuma outra UI de chat de agente fora de `AgenteChat.tsx`).

### 4. Geração automática de prompt com efeito streaming

Hoje `generate-agent-instructions` retorna o prompt inteiro de uma vez. Vou:

- Atualizar a edge function para suportar `stream: true` (SSE da Lovable AI Gateway) — repassando o body como já faz `chat-with-agent`.
- No `AgentesIA.tsx`, ler o stream do `fetch` direto (não dá para streamar via `supabase.functions.invoke`) e ir atualizando `editing.system_prompt` token a token.
- Renomear o botão para **"✨ Gerar instruções com IA"** (texto pedido). Funciona com nome + descrição preenchidos.
- Modelo usado para gerar continua `google/gemini-2.5-pro` (mais capaz, melhor para escrita de prompts).

### 5. Seletor de modelo por agente

A coluna `model` em `intranet_agents` já existe e já é usada pela `chat-with-agent`. Apenas preciso:

- Atualizar a constante `MODELS` em `AgentesIA.tsx` para as 4 opções pedidas (com os mapeamentos da Opção A acima):

```ts
const MODELS = [
  { value: "openai/gpt-5",                 label: "Claude Sonnet 4 (padrão)" },
  { value: "openai/gpt-5-mini",            label: "Claude Haiku 4" },
  { value: "google/gemini-2.5-flash",      label: "Gemini 2.5 Flash" },
  { value: "google/gemini-2.5-pro",        label: "Gemini 2.5 Pro" },
];
```

- Default em `openNew()` passa a ser `openai/gpt-5`.
- Nenhuma migration necessária — coluna `model` já é `text` livre.

### Pesquisa Jurisprudencial

**Não tocada.** Nem rota, nem página, nem hook.

---

### Resumo de arquivos

**Editados**
- `src/components/layout/AppSidebar.tsx` — submenu IA com 6 itens.
- `src/App.tsx` — rotas `/corretor-portugues` e `/gerador-qrcode`.
- `src/pages/ia/AgentesIA.tsx` — cards premium, lista MODELS atualizada, default model, streaming do gerador de prompt.
- `src/components/ia/MessageActions.tsx` — 3 botões diretos (Copiar / PDF / Word) + menu "Mais" para MD/TXT.
- `supabase/functions/generate-agent-instructions/index.ts` — suporte a `stream: true` (SSE).

**Criados**
- `src/pages/ia/CorretorPortugues.tsx` — página simples de revisão de texto PT-BR (textarea de entrada + saída em markdown via Lovable AI; sem persistência).

**Sem alterações**
- `supabase/functions/chat-with-agent/index.ts` (já lê `agent.model`).
- Tabela `intranet_agents` (coluna `model` já existe).
- `PesquisaJurisprudencial.tsx` e tudo dela.

---

**Confirma a Opção A (rótulos "Claude" mas engine Gemini/GPT da Lovable AI) para eu seguir?** Se preferir Opção B (Anthropic real), digo antes de começar.