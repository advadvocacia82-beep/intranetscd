
# Plano: Melhorias na IA da Central de Atendimento

## Resumo das 3 solicitações

1. **Treinamentos enriquecidos** — suporte a vídeo, PDF, imagem e texto no dialog de adicionar documento
2. **IA por número de WhatsApp** — criar uma camada de "Agentes" onde cada agente tem sua própria configuração de IA, vinculado a um número/instância Z-API
3. **Preenchimento automático via site** — buscar o site do escritório, extrair informações e preencher perfil e base de conhecimento da IA

---

## Parte 1 — Treinamentos: suporte a múltiplos tipos de conteúdo

### O que mudar em `IATab.tsx` → `TreinamentosTab`

O dialog de adicionar documento será substituído por um modal com 4 abas:

- **Texto** — campo título + textarea (comportamento atual)
- **Arquivo (PDF/Imagem/Doc)** — input de arquivo com drag-and-drop; o conteúdo será extraído/descrito e salvo como texto no campo `content`; o arquivo será enviado para o storage do Lovable Cloud no bucket `ai-training-files`; metadados (`file_name`, `file_url`, `content_type`) serão salvos na tabela `ai_training_documents`
- **Vídeo** — upload de vídeo ou link URL; o vídeo é salvo no storage; o campo `content` recebe a transcrição gerada pela IA (gemini-2.5-flash) ou uma descrição do arquivo
- **URL/Site** — campo para digitar uma URL; o sistema chama a edge function `ai-legal` (já existente) ou uma nova função `scrape-url` para buscar e extrair o texto da página, salvando como documento de treinamento

### Mudanças técnicas

**`src/pages/whatsapp/IATab.tsx`:**
- Substituir o dialog simples por um `Dialog` com `Tabs` internas (Texto | Arquivo | Vídeo | URL)
- Aba Arquivo: `<input type="file" accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp">` + drag-and-drop; ao selecionar, faz upload para Supabase Storage bucket `ai-training-files` e salva metadados
- Aba Vídeo: `<input type="file" accept="video/*,audio/*">` + campo URL alternativo
- Aba URL: input de URL + botão "Buscar Conteúdo" que chama edge function `scrape-training-url`

**Nova edge function `supabase/functions/scrape-training-url/index.ts`:**
- Recebe `{ url }` no body
- Faz `fetch(url)` e extrai texto do HTML (remove tags, scripts, style)
- Limita a 10.000 chars
- Retorna `{ title, content }` para o frontend salvar no banco

**Novo bucket de storage:**
```sql
INSERT INTO storage.buckets (id, name, public) VALUES ('ai-training-files', 'ai-training-files', true);
```
Com política RLS para usuário autenticado fazer upload.

**`src/hooks/useWhatsapp.ts`:**
- Adicionar `uploadTrainingFile(file: File): Promise<{ url: string }>` usando `supabase.storage.from('ai-training-files').upload()`

---

## Parte 2 — IA por número de WhatsApp (Agentes separados)

### Nova arquitetura: "Agentes de IA"

Em vez de uma única configuração de IA por usuário, criar o conceito de **Agentes** onde cada agente tem sua própria configuração e pode ser vinculado a conversas/números específicos.

**Nova migration SQL:** adicionar coluna `agent_id` (uuid, nullable) na tabela `whatsapp_conversations` e criar tabela `whatsapp_agents`:

```sql
CREATE TABLE public.whatsapp_agents (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  name text NOT NULL DEFAULT 'Agente Padrão',
  zapi_instance_id text,
  zapi_token text,
  phone_number text,
  is_default boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
-- RLS: user_id = auth.uid()

ALTER TABLE public.whatsapp_conversations ADD COLUMN agent_id uuid REFERENCES public.whatsapp_agents(id);
```

**`ai_assistant_config`:** adicionar coluna `agent_id` (uuid, nullable, FK whatsapp_agents) para que cada agente tenha sua configuração própria. Alternativamente (mais simples e sem quebrar o que já existe): adicionar coluna `whatsapp_agent_id` na tabela `ai_assistant_config`.

### UI: seletor de agente na aba IA

A aba de Inteligência Artificial ganhará um **seletor de agente** no topo:

```
[Agente Padrão ▼]  [+ Novo Agente]
```

Ao trocar de agente, toda a configuração (Perfil, Trabalho, Treinamentos, Intenções) é carregada para esse agente específico. Cada agente armazena:
- Sua própria linha em `ai_assistant_config` (diferenciada pelo `agent_id`)
- Seus próprios documentos em `ai_training_documents` (coluna `agent_id`)
- Suas próprias intenções em `ai_intents` (coluna `agent_id`)

**Sidebar de conversa (`ConversasTab.tsx`):**
- Dropdown para selecionar qual agente está ativo nessa conversa
- O `zapi-webhook` consulta o `agent_id` da conversa para buscar a configuração correta da IA

### Mudanças técnicas

**Migration:**
- Criar tabela `whatsapp_agents`
- Adicionar `agent_id` em `whatsapp_conversations`, `ai_assistant_config`, `ai_training_documents`, `ai_intents`

**`src/hooks/useWhatsapp.ts`:**
- Adicionar `useAgents()` com CRUD
- Modificar `useAiConfig(agentId?)`, `useTrainingDocs(agentId?)`, `useIntents(agentId?)` para filtrar por `agent_id`

**`src/pages/whatsapp/IATab.tsx`:**
- Adicionar seletor de agente no topo
- Passar `agentId` para todos os sub-componentes

**`supabase/functions/zapi-ai-respond/index.ts`:**
- Buscar `agent_id` da conversa antes de carregar `ai_assistant_config`

---

## Parte 3 — Preenchimento automático via site do escritório

### Fluxo

1. O usuário digita a URL do site na aba **Perfil** (campo já existe: `website_url`)
2. Clica em botão **"Importar dados do site"**
3. O sistema chama a edge function `scrape-training-url` com a URL
4. Com o conteúdo extraído, faz uma segunda chamada para a IA (Lovable AI / gemini-2.5-flash) com prompt:

```
Com base no conteúdo do site abaixo, extraia: nome da empresa, descrição resumida (max 200 chars), 
e crie um prompt de comportamento para um assistente jurídico que atenda clientes com propósito 
de vendas, suporte, agendamento e informações. Retorne JSON:
{ "company_name": "", "company_description": "", "behavior_prompt": "" }
```

5. Os campos são preenchidos automaticamente no formulário do Perfil
6. Opcionalmente, o conteúdo completo do site é adicionado como documento de treinamento ("Conteúdo do Site")

**Na aba Perfil, o campo "Propósito" será alterado para suporte múltipla seleção** (checkboxes ou multi-select) com as opções: Vendas, Suporte, Agendamento, Informações — todos marcados por padrão para o novo agente.

---

## Arquivos a criar/modificar

### Criar
- `supabase/functions/scrape-training-url/index.ts` — busca e extrai texto de URL
- `supabase/migrations/[ts]_whatsapp_agents.sql` — nova tabela + colunas agent_id

### Modificar
- `src/pages/whatsapp/IATab.tsx` — seletor de agente, modal rico de treinamento, importação de site
- `src/hooks/useWhatsapp.ts` — hooks de agente, atualização dos hooks filtrados por agent_id, upload de arquivo
- `supabase/config.toml` — registrar `scrape-training-url`
- `supabase/functions/zapi-ai-respond/index.ts` — buscar configuração pelo agent_id da conversa
- `supabase/functions/zapi-webhook/index.ts` — passar agent_id nas chamadas de IA

---

## Sequência de implementação

1. Migration SQL (tabela `whatsapp_agents` + colunas `agent_id`)
2. Edge function `scrape-training-url`
3. Hook `useAgents()` + atualizar hooks existentes para aceitar `agentId`
4. Atualizar `IATab.tsx`: seletor de agente + modal rico de treinamento + importação de site
5. Atualizar `zapi-ai-respond` e `zapi-webhook` para respeitar `agent_id`
6. Bucket de storage `ai-training-files` para arquivos de treinamento

---

## Observação sobre o site do escritório

O usuário mencionou que vai fornecer a URL do escritório. O preenchimento automático acontecerá pelo botão na aba Perfil após o usuário digitar a URL no campo "URL do Site" e clicar em "Importar dados do site". Não será feito neste momento pois a URL ainda não foi informada.
