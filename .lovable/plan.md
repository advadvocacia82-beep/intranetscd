# Plano — Grupo "Ferramentas & IA" (Replicação Completa Faseada)

Como na resposta anterior você optou por **entrega faseada (1 módulo por mensagem)** e a Fase 1 (Assistente de IA simples) já está pronta, este plano agora cobre **todas as fases restantes** do escopo expandido que você acabou de enviar (com upload de arquivo, voz, templates, favoritos, multi-provider etc.).

## Estado atual já implementado

- `/ia/assistente` — versão básica (chat + histórico + 4 modelos via Lovable AI). Será **expandido** na Fase 2.
- `/ia/pesquisa-jurisprudencial` — mantido como está.
- `/integracoes` (CentralIntegracoes) — já existe; será **substituído** pela versão nova da Fase 6.
- `/utilidades/qrcode` (QRCodeGenerator) — já existe; será **migrado** para `/gerador-qrcode` com realtime + persistência na Fase 7.

## Decisão sobre rotas

Adoto **as rotas do prompt novo** (`/assistente-ia`, `/agentes-ia`, `/tools/rotadoc`, `/integracoes`, `/corretor-portugues`, `/gerador-qrcode`) e mantenho as antigas como redirects para não quebrar links salvos.

## Decisão sobre providers de IA

A maioria dos modelos do prompt (GPT-5.2, Claude, Perplexity, Manus, OpenAI direto) exige API keys que você ainda não configurou. Estratégia:

- **Providers ativos imediatamente** (Lovable AI Gateway, sem secret extra): Gemini 2.5 Flash/Pro/Flash-Lite, Gemini 3 Flash/Pro Preview, GPT-5/Mini/Nano, GPT-5.2.
- **Providers opcionais** (mostrados no seletor mas desabilitados até secret existir): Claude (`ANTHROPIC_API_KEY` ✅ já existe → será ativado), Perplexity, OpenAI direto, Manus.
- A edge function detecta secret ausente e retorna erro amigável ("Configure ANTHROPIC_API_KEY para usar Claude").

## Fases restantes

### Fase 2 — Assistente de IA expandido (`/assistente-ia`)

- **Migration**: criar `ai_prompt_templates`, `ai_message_favorites`; renomear/migrar `ai_assistant_conversations`→`ai_conversations`, `ai_assistant_messages`→`ai_messages` (com colunas `attachments jsonb`, `images jsonb`); RLS por `user_id`.
- **Edge Function `ai-assistant**` (substitui `ai-assistant-chat`): roteamento por provider, suporte a anexos (texto extraído + imagens base64 para modelos de visão), streaming SSE, tratamento 429/402.
- **Edge Function `voice-to-text**`: já existe — reaproveitar.
- **Frontend** (`AssistenteIA.tsx` reescrito):
  - Sidebar de conversas + botão "Nova"
  - Header: seletor de modelo agrupado por provider, Templates (modal com lista do `ai_prompt_templates`), Favoritos (drawer), Exportar TXT/PDF (`jspdf`)
  - Input: anexar até 5 arquivos (FileUpload existente), gravar voz (MediaRecorder→base64→`voice-to-text`), enviar/cancelar
  - Mensagens: bolhas user/assistant, MarkdownRenderer, ações Copiar / Ouvir (Web Speech API `speechSynthesis` pt-BR) / Favoritar
- **Seed**: 5–8 templates jurídicos iniciais (petição, parecer, contrato, etc.).

### Fase 3 — Agentes de IA (`/agentes-ia` + `/agentes-ia/:agentId`)

- **Migration**: `intranet_agents`, `intranet_agent_conversations`, `intranet_agent_messages`, `agent_usage_history`. RLS: leitura pública (autenticada) dos agentes ativos; conversas/mensagens por `user_id`; admin gerencia agentes.
- **Edge Function `chat-with-agent**`: carrega `agent.instructions` como system prompt, stream SSE via Lovable AI.
- **Páginas**:
  - `AgentesIA.tsx`: 3 tabs (Intranet | ChatGPT externos | Histórico). Grid de cards. `CreateAgentDialog` (admin) com campos nome/objetivo/instruções/modelo/emoji.
  - `AgenteChatPage.tsx`: chat com sidebar de conversas, MarkdownRenderer, botões Baixar PDF/DOCX/TXT, Copiar.
- **Seed**: 3 agentes exemplo (Pesquisa Jurisprudencial, Redator de Petições, Resumidor de Processos).

### Fase 4 — RotaDoc (`/tools/rotadoc`)

- **Dependências**: `heic2any`, `pdf-lib`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`.
- **Edge Functions**:
  - `auto-crop-document`: Gemini 2.5 Pro Vision detecta bordas/rotação, retorna percentuais.
  - `process-documents`: corrige orientação + gera PDF por arquivo, retorna data URIs.
- **Migration**: `usage_history` (genérica).
- **Frontend** (`RotaDoc.tsx`): upload (HEIC convertido no browser), grid drag-and-drop de cards (`RotaDocFileCard`), botão "Aplicar IA em todos" com progresso, opção juntar/separar, merge client-side com `pdf-lib`, downloads individuais e em lote.

### Fase 5 — Corretor de Português (`/corretor-portugues`)

- **Edge Function `check-portuguese**`: extrai texto de PDF/DOCX (PDF: `pdf-parse` Deno; DOCX: parser básico ou converte texto via cliente), envia a Gemini 2.5 Pro com tool calling para retornar JSON estruturado `{ erros: [{tipo, trecho_original, sugestao, explicacao}] }`. Trata 429/402.
- **Frontend**: `CorretorPortugues.tsx` com `CorretorUpload` (dropzone) + `CorretorReport` (resumo por tipo + lista filtrada por badge de tipo).

### Fase 6 — Integrações (`/integracoes` reescrito)

- **Migration**: `integration_settings` (id, integration_id unique, is_active, test_status, last_tested_at). RLS: leitura/escrita só admin.
- **Edge Function `integration-test**`: testa conectividade (chama endpoint conhecido de cada provider configurado).
- **Frontend**: substitui `CentralIntegracoes` atual. 3 KPIs de resumo, agrupamento por categoria (Jurídico, CRM, Comunicação, IA, Produtividade), card por integração com toggle ativo/inativo + badge status + botão Testar. Mapa fixo das 9 integrações listadas no prompt.

### Fase 7 — Gerador de QR Code (`/gerador-qrcode`)

- **Dependências**: `qrcode` + `@types/qrcode`.
- **Migration**: tabela `qr_codes` (url, title, created_by, qr_code_data text, created_at). RLS: usuário vê os seus + todos veem histórico geral autenticado. Admin pode deletar. Habilitar realtime: `ALTER PUBLICATION supabase_realtime ADD TABLE qr_codes`.
- **Frontend**: `GeradorQRCode.tsx` substituindo o atual `/utilidades/qrcode`. Layout 2 colunas: gerador (input título+url, preview, baixar PNG, copiar) | histórico (subscription realtime, baixar/excluir admin).

### Atualizações do menu (todas as fases tocam isto)

`AppSidebar.tsx` — grupo "Inteligência Artificial" passa a ser **"Ferramentas & IA"** (ícone Sparkles) com:

1. Assistente de IA → `/assistente-ia`
2. Agentes de IA → `/agentes-ia`
3. RotaDoc → `/tools/rotadoc`
4. Pesquisa Jurisprudencial → `/ia/pesquisa-jurisprudencial` *(mantido)*
5. Integrações → `/integracoes` *(movido para este grupo)*
6. Corretor de Português → `/corretor-portugues`
7. Gerador de QR Code → `/gerador-qrcode`

`App.tsx` — adicionar 7 novas rotas + redirects das antigas (`/ia/assistente` → `/assistente-ia`, `/utilidades/qrcode` → `/gerador-qrcode`).

## Detalhes técnicos relevantes

- Todas edge functions: CORS padrão, autenticação via JWT (`getClaims`) exceto `chat-with-agent` que aceita anon key como pedido.
- Streaming SSE: padrão já estabelecido em `src/lib/ai-client.ts` — reaproveitar parser linha-a-linha.
- Markdown: `react-markdown` já instalado.
- Tabela `usage_history` reaproveitada por RotaDoc, Corretor e QR Code (campo `tool_name` distingue).
- Limpeza no fim: deletar `QRCodeGenerator.tsx` e `Integracoes.tsx` antigos; deletar edge function antiga `ai-assistant-chat`.

## Sequência de entrega proposta

Cada fase em **uma mensagem separada** (você responde "próxima fase" entre elas):

1. **Esta resposta**: aprovar plano + atualizar menu + adicionar rotas placeholder + Fase 2 (Assistente expandido completo).
2. Fase 3 (Agentes de IA).
3. Fase 4 (RotaDoc).
4. Fase 5 (Corretor PT).
5. Fase 6 (Integrações novas).
6. Fase 7 (QR Code novo) + limpeza final.

## **Providers de IA** — Boa decisão separar os que funcionam imediatamente (Lovable AI Gateway) dos que precisam de API key. O `ANTHROPIC_API_KEY` já existe no Supabase então Claude já ativa na Fase 2.

**Fases bem ordenadas** — Faz sentido começar pelo Assistente (Fase 2) pois as outras fases dependem de padrões estabelecidos ali (SSE streaming, edge functions, etc.).