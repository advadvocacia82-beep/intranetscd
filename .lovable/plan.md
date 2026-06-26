## Migração de Agentes IA: WhatsApp → Automação

**Estado atual:** já existe `/automacao/agentes` (`AgentesAutomacao.tsx`) e a tabela `whatsapp_ai_agents_pack` é a fonte única de agentes do Comercial/Atendimento. O `ComercialWhatsApp.tsx` também tem editor inline (prompt, modelo, temperatura). É esse editor inline que precisa sumir e ser substituído por seletor read-only.

---

### Fase 1 — Banco (migration)

1. Tabela `whatsapp_ai_agents_pack_versions` (versionamento de prompt):
   - `id`, `agent_id` (FK → pack), `versao` (int), `system_prompt`, `modelo`, `temperatura`, `changed_by` (uuid), `change_note`, `created_at`.
   - Trigger `trg_agents_pack_version` em UPDATE quando `system_prompt`/`modelo`/`temperatura` mudam → insere snapshot + incrementa `versao_prompt` no pack.
2. Coluna `versao_prompt int default 1` em `whatsapp_ai_agents_pack`.
3. Coluna `direcionamento text` (humano / crm / agenda / encerramento) em `whatsapp_ai_agents_pack`.
4. GRANT + RLS de leitura para `authenticated`, escrita só para `admin` ou owner do agente (mantém padrão atual).

### Fase 2 — Edge Functions

1. **`automacao-agent-generate-prompt`** (nova): wrapper limpo do `whatsapp-agent-generate-prompt` aceitando `agent_type`, `goal`, `office_context`, retornando prompt otimizado. Reusa Anthropic + cache MD5 quando possível.
2. **`automacao-agent-test`** (nova): recebe `agent_id` + `user_message`, executa o prompt do agente (Anthropic) e retorna resposta para simulador, sem tocar em conversa/lead.
3. Garantir que `comercial-auto-agent` continua lendo o prompt direto de `whatsapp_ai_agents_pack` (já faz). Nenhuma lógica de IA fica em código de WhatsApp.

### Fase 3 — UI Automação (`/automacao/agentes`)

Reformar `AgentesAutomacao.tsx` em layout de gestão completa:
- Lista de agentes com badges (ativo/inativo, setor, direcionamento, versão).
- Botões: **Novo**, **Editar**, **Duplicar**, **Excluir**, **Ativar/Inativar**, **Testar**, **Histórico**.
- Modal de edição com campos: nome, objetivo (description), prompt completo (Textarea grande), modelo, temperatura, direcionamento (Select), status. Botão **"Gerar prompt com IA"** chamando `automacao-agent-generate-prompt`.
- Modal **Simular conversa**: input mensagem + saída do agente via `automacao-agent-test`.
- Drawer **Histórico de versões**: lista versões, botão "Restaurar esta versão" (escreve de volta no agente, o que gera nova versão automaticamente).

### Fase 4 — WhatsApp Comercial vira só interface

Em `src/pages/comercial/ComercialWhatsApp.tsx`:
- Remover qualquer formulário/modal de edição de agente (prompt, modelo, temperatura, system_prompt etc.).
- Dropdown de agentes continua, **read-only**, listando `whatsapp_ai_agents_pack` setor=comercial, ativos.
- Adicionar link "Gerenciar agentes em Automação →" que navega para `/automacao/agentes?sector=comercial`.
- Mesma limpeza em qualquer outra tela WhatsApp (`/whatsapp` IA tab → também redirecionar para Automação ou virar read-only).

### Fase 5 — Sidebar/Manual

- Garantir que "Automação > Agentes IA" aparece como item primário.
- Atualizar manual: agentes só se editam em Automação.

---

### Entregável visível

- `/automacao/agentes` com CRUD completo, gerador de prompt IA, simulador, histórico de versões.
- `/comercial/whatsapp` sem editor de agente — só seleção.
- Banco: `whatsapp_ai_agents_pack_versions` + colunas `versao_prompt` e `direcionamento`.

### Fora do escopo desta rodada

- Migrar agentes do módulo IA genérico (`intranet_agents`) — eles atendem chat interno, não WhatsApp; ficam como estão.
- Refatorar `comercial-auto-agent` (já lê do pack corretamente).
