## Objetivo

Adicionar um novo submenu **"Arquivos dos Agentes"** em **agentes de ia** que permita enviar PDFs/DOCX/TXT/imagens, vinculá-los a um agente específico e fazer com que o agente leia o conteúdo desses arquivos antes de gerar qualquer resposta.

A tabela `ai_training_documents` e o bucket `ai-training-files` já existem (com colunas `agent_id`, `content`, `file_url`, etc.) — só falta a UI dedicada e a leitura no edge function.

## Escopo (não altera layout/menu/cards existentes)

### 1. Sidebar e rota

- `src/components/layout/AppSidebar.tsx`: adicionar item `{ label: "Arquivos dos Agentes", path: "/ia/arquivos-agentes" }` no grupo Inteligência Artificial (depois de "Agentes de IA").
- `src/App.tsx`: registrar a rota.

### 2. Nova página `src/pages/ia/ArquivosAgentes.tsx`

Layout consistente com o resto do módulo IA (rounded-2xl fintech, sem mexer em outros componentes):

- Lista de agentes (`intranet_agents`) num seletor / coluna lateral.
- Para o agente selecionado: tabela com arquivos vinculados (nome, tipo, tamanho, status, "principal", ações).
- Botão **"Enviar arquivo"** → upload para bucket `ai-training-files` (PDF/DOCX/TXT/PNG/JPG, máx 20MB cada).
- Após upload: cria linha em `ai_training_documents` com `agent_id`, `file_url`, `file_name`, `content_type`, `status='processing'` e dispara extração.
- Ações por arquivo: **remover**, **marcar como modelo principal**, **ver conteúdo extraído**.

### 3. Extração de conteúdo

- Reutilizar a função `process-documents` (já existe) ou criar `extract-training-doc` que:
  - Recebe `document_id`.
  - Faz download do arquivo do storage.
  - Extrai texto: PDF (pdf-parse via esm.sh), DOCX (mammoth), TXT (direto), imagens (OCR opcional via Lovable AI gemini-flash com vision).
  - Salva o texto em `ai_training_documents.content` e `status='ready'`.
- Coluna `is_primary boolean` adicionada via migration (default false; única por agente quando true).

### 4. Edge function `chat-with-agent` lê os arquivos antes de responder

Logo após carregar o `agent`, buscar:

```ts
const { data: docs } = await supabase
  .from("ai_training_documents")
  .select("title, file_name, content, is_primary")
  .eq("agent_id", agentId)
  .eq("status", "ready")
  .order("is_primary", { ascending: false })
  .limit(20);
```

Concatenar em um bloco anexado ao `system_prompt`:

```
INSTRUÇÕES OBRIGATÓRIAS — MODELOS DE REFERÊNCIA:
Antes de gerar qualquer documento ou resposta, leia e siga os arquivos abaixo
vinculados a este agente. Mantenha estrutura, linguagem, formatação e padrão
jurídico desses modelos. Use o(s) marcado(s) como [PRINCIPAL] como base prioritária.

=== ARQUIVO: <file_name> [PRINCIPAL?] ===
<content (truncado a ~6k chars cada)>
```

Truncar cada arquivo (6k chars) e o bloco total (40k chars) para caber no contexto. Aplicar para os 3 caminhos (Anthropic, Perplexity, Lovable Gateway).

### 5. Migration

```sql
ALTER TABLE public.ai_training_documents
  ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS file_size_bytes integer;

CREATE UNIQUE INDEX IF NOT EXISTS ai_training_one_primary_per_agent
  ON public.ai_training_documents(agent_id) WHERE is_primary;

CREATE INDEX IF NOT EXISTS idx_ai_training_agent_status
  ON public.ai_training_documents(agent_id, status);
```

RLS: usuários autenticados aprovados podem CRUD em arquivos dos agentes que possuem ou que são públicos (alinhar à policy já existente da tabela).

## Não muda

- Cards de agente, página `AgentesIA`, página `AgenteChat`, design global, sidebar existente além do novo item.

## Resultado

- Submenu novo em IA → Arquivos dos Agentes.
- Upload, vínculo e marcação de "principal" funcionando.
- Toda resposta do `chat-with-agent` agora carrega os modelos vinculados e instrui o agente a segui-los antes de gerar.   
# LÓGICA CORRETA — ARQUIVOS DOS AGENTES
  Implementar arquivos em dois lugares:
  ## 1. CRIAÇÃO/EDIÇÃO DO AGENTE
  Na tela do agente, adicionar campo:
  Arquivos vinculados ao agente
  Permitir:
  - enviar PDF/DOCX/TXT/imagem;
  - listar arquivos enviados;
  - remover arquivo;
  - marcar arquivo como principal.
  O prompt do agente deve incluir a regra:
  "Antes de gerar qualquer documento, leia os arquivos vinculados a este agente e siga a estrutura, linguagem e padrão jurídico dos modelos."
  ## 2. CHAT DO AGENTE
  Na edge function chat-with-agent, antes de responder, buscar na tabela:
  ai_training_documents
  todos os arquivos do agent_id com status='ready'.
  Depois, anexar o conteúdo ao system_prompt.
  ## REGRA OBRIGATÓRIA
  Não basta o prompt mandar ler os arquivos.
  O sistema precisa carregar o conteúdo real dos arquivos na hora da conversa.
  Fluxo correto:
  Upload do arquivo
  ↓
  Extrai texto
  ↓
  Salva em ai_training_documents.content
  ↓
  Usuário conversa com agente
  ↓
  chat-with-agent busca os arquivos
  ↓
  IA gera a peça seguindo os modelos
  ## RESULTADO
  O agente vai gerar documentos com base nos arquivos enviados, mantendo:
  - estrutura;
  - linguagem;
  - tópicos;
  - padrão jurídico;
  - estilo do escritório.