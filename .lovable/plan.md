

## Plano: Atualizações 2 e 3 — Agente IA com Agenda + Botão Agente por Conversa

### Análise do Estado Atual

O sistema já possui:
- Agentes de IA criados/configurados na aba IA (`IATab.tsx`) e em `AgentesIA.tsx`
- Seletor de agente por conversa no header do `ChatPanel` (campo `agent_id` em `whatsapp_conversations`)
- Toggle IA ativa/pausada (`ai_disabled`)
- Edge function `zapi-ai-respond` que verifica `agent_id` da conversa e responde via Lovable AI
- Edge function `google-calendar-sync` com operação `available-slots`

O que já existe e será **mantido/melhorado** (não duplicado):
- O seletor de agente no ChatPanel header já funciona como o "Botão Agente" pedido na Atualização 3
- A tabela `whatsapp_conversations.agent_id` já vincula agente a conversa

### O que precisa ser feito

---

### 1. Migração SQL — Tabela `agent_config`

Nova tabela para configurações de agenda/horário por agente:

```sql
CREATE TABLE agent_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agente_id uuid NOT NULL UNIQUE,
  user_id uuid REFERENCES auth.users(id),
  horario_inicio time DEFAULT '08:00',
  horario_fim time DEFAULT '18:00',
  dias_atendimento text[] DEFAULT ARRAY['seg','ter','qua','qui','sex'],
  duracao_consulta integer DEFAULT 60,
  endereco_escritorio text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE agent_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_config" ON agent_config FOR ALL USING (auth.uid() = user_id);
```

**Nota:** A tabela `conversa_agentes` solicitada na Atualização 3 **não será criada** pois o campo `whatsapp_conversations.agent_id` já cumpre exatamente essa função. Criar uma tabela separada seria redundante.

### 2. Editar IATab.tsx — Campos de Configuração de Agenda

No formulário de configuração de cada agente, adicionar nova aba/seção "Agenda" com:
- Horário de início / fim (time inputs)
- Dias de atendimento (checkboxes seg-dom)
- Duração por consulta (select: 30/45/60/90/120 min)
- Endereço do escritório (textarea)
- Contador de "X conversas ativas" com este agente
- Botão "Ver conversas" que redireciona para aba Conversas com filtro

### 3. Melhorar Seletor de Agente no ChatPanel (ConversasTab.tsx)

O seletor atual já funciona mas será aprimorado para:
- Usar Popover em vez de DropdownMenu para layout mais rico
- Mostrar descrição de cada agente
- Opção fixa "Sem agente (atendimento manual)" no topo
- Link "+ Criar novo agente" no rodapé
- Botão verde quando agente ativo, cinza quando sem agente

### 4. Badge de Agente na Lista de Conversas (ConvItem)

- Adicionar badge azul com ícone Bot no avatar quando `agent_id` não é null
- Tooltip com nome do agente

### 5. Atualizar `zapi-ai-respond` — Fluxo de Agendamento

Modificar a edge function para:
- Detectar intenções de agendamento no texto ("quero marcar", "agendar", "tem horário", etc.)
- Quando detectado: buscar `agent_config` do agente ativo para obter horários/duração
- Chamar `google-calendar-sync` com `available-slots` para verificar horários livres
- Incluir slots disponíveis no contexto do prompt para a IA sugerir horários
- Quando confirmado: criar agendamento via `google-calendar-sync` com `origem='whatsapp'`
- Incluir endereço do escritório na mensagem de confirmação

### 6. Hook `useAgentConfig.ts`

Novo hook para CRUD da tabela `agent_config`:
- `useAgentConfig(agentId)` — busca config
- `useSaveAgentConfig` — mutation para salvar
- `useConversasComAgente(agentId)` — conta conversas ativas

### Arquivos

| Ação | Arquivo |
|------|---------|
| Migração | Tabela `agent_config` |
| Criar | `src/hooks/useAgentConfig.ts` |
| Editar | `src/pages/whatsapp/IATab.tsx` — campos de agenda + contador |
| Editar | `src/pages/whatsapp/ConversasTab.tsx` — melhorar seletor agente + badge na lista |
| Editar | `supabase/functions/zapi-ai-respond/index.ts` — fluxo de agendamento |

