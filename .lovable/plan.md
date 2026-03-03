

## Plano: Agentes de IA no CRM com Ativação por Conversa

### Análise do Estado Atual

O sistema já possui uma infraestrutura robusta de agentes de IA:
- Tabela `whatsapp_agents` com campos: name, description, is_active, zapi credentials
- Tabela `ai_assistant_config` com: behavior_prompt, communication_style, response_delay, emojis, etc.
- Edge function `zapi-ai-respond` que busca o `agent_id` da conversa e carrega config/treinamentos específicos
- IATab completa com perfil, trabalho, treinamentos e intenções por agente
- Toggle de IA por conversa (`ai_disabled` na conversa)
- Hook `useAssignAgent` que vincula `agent_id` a uma conversa

**O que falta:** modelo selecionável, temperatura, limite de tokens, mensagem inicial, modo híbrido (sugestão vs automático), horário de funcionamento, e um submenu dedicado no CRM.

### Alterações

#### 1. Migração: Novos campos em `ai_assistant_config`

```sql
ALTER TABLE ai_assistant_config
  ADD COLUMN IF NOT EXISTS ai_model text DEFAULT 'google/gemini-2.5-flash',
  ADD COLUMN IF NOT EXISTS temperature numeric(3,2) DEFAULT 0.7,
  ADD COLUMN IF NOT EXISTS max_tokens integer DEFAULT 450,
  ADD COLUMN IF NOT EXISTS initial_message text,
  ADD COLUMN IF NOT EXISTS mode text DEFAULT 'automatic', -- automatic, assistant
  ADD COLUMN IF NOT EXISTS working_hours_enabled boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS working_hours_start time DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS working_hours_end time DEFAULT '18:00',
  ADD COLUMN IF NOT EXISTS working_days text DEFAULT '1,2,3,4,5',
  ADD COLUMN IF NOT EXISTS out_of_hours_message text;
```

#### 2. Menu CRM: Adicionar "Agentes de IA" (`AppSidebar.tsx`)

Adicionar submenu `/crm/agentes-ia` dentro do grupo CRM:
```
CRM
├── Clientes
├── Oportunidades
├── Leads
├── Pipeline
└── Agentes de IA  (novo)
```

#### 3. Nova página: `src/pages/crm/AgentesIA.tsx`

Página dedicada de gerenciamento de agentes com:
- Lista de agentes em cards (nome, descrição, status, modelo)
- Criar/Editar/Duplicar/Excluir agente
- Formulário completo: nome, descrição, prompt, modelo (select com modelos disponíveis), temperatura (slider), limite de tokens, mensagem inicial, modo (automático/assistente), horário de funcionamento
- Reutiliza hooks existentes: `useAgents`, `useAiConfig`, `useTrainingDocs`, `useIntents`

#### 4. Ativação por Conversa (`ConversasTab.tsx`)

Substituir o toggle simples de IA no header do ChatPanel por:
- Botão "Ativar Agente IA" que abre dropdown com lista de agentes disponíveis
- Ao selecionar, vincula `agent_id` à conversa via `useAssignAgent` (já existe no hook)
- Indicador visual: badge com nome do agente ativo
- Opção "Desativar" para remover agente

#### 5. Edge function `zapi-ai-respond` (atualização)

- Ler `ai_model`, `temperature`, `max_tokens` do `ai_assistant_config`
- Usar no payload para Lovable AI Gateway
- Verificar horário de funcionamento antes de responder
- Enviar `initial_message` na primeira interação
- Modo "assistant": salvar sugestão como mensagem draft (não enviar automaticamente)

#### 6. Rota (`App.tsx`)

Adicionar rota `/crm/agentes-ia` → `AgentesIA`

### Arquivos

| Ação | Arquivo |
|------|---------|
| Migração | Novos campos em `ai_assistant_config` |
| Editar | `src/components/layout/AppSidebar.tsx` — submenu CRM |
| Criar | `src/pages/crm/AgentesIA.tsx` — página de gerenciamento |
| Editar | `src/App.tsx` — rota `/crm/agentes-ia` |
| Editar | `src/pages/whatsapp/ConversasTab.tsx` — seletor de agente por conversa |
| Editar | `supabase/functions/zapi-ai-respond/index.ts` — modelo/temp/tokens/horário |
| Editar | `src/hooks/useWhatsapp.ts` — tipos AiConfig atualizados |

