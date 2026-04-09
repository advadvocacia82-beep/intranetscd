

## Plano: Corrigir Envio de Relatório Semanal + Adicionar Logs

### Problemas Identificados

1. **Config salva com `enabled: false`** — o registro no banco está com `enabled: false`, então o "Enviar agora" chama a edge function mas ela retorna "No active configs" e não envia nada.
2. **"Enviar agora" não deveria depender de `enabled`** — o botão manual deve enviar mesmo se o automático estiver desativado.
3. **Sem tabela de logs** — não há como rastrear histórico de envios.
4. **Edge function usa `SUPABASE_SERVICE_ROLE_KEY`** para ler configs mas a config está com RLS — não é o problema pois service role bypassa RLS, porém o `enabled=false` bloqueia.
5. **Sem feedback detalhado** — o frontend mostra só "Relatório enviado!" sem mostrar o resultado real da Z-API.

### Solução

#### 1. Nova tabela `weekly_report_logs`

Migração SQL para criar tabela de logs:
- `id`, `config_id`, `group_id`, `group_name`, `status` (sent/failed), `message_preview`, `tasks_overdue`, `tasks_upcoming`, `error_message`, `sent_at`
- RLS para authenticated users visualizarem

#### 2. Atualizar Edge Function `send-weekly-task-report`

- Aceitar parâmetro opcional `{ manual: true }` no body — quando manual, buscar configs **independente do `enabled`**, usando o `user_id` do body ou todas as configs
- Adicionar logs detalhados com `console.log` em cada etapa (busca configs, busca tarefas, monta mensagem, envia Z-API, resposta)
- Inserir registro na tabela `weekly_report_logs` após cada tentativa de envio (sucesso ou falha)
- Retornar dados detalhados: quantidade de tarefas, preview da mensagem, resultado Z-API

#### 3. Atualizar Frontend `Tarefas.tsx`

- **"Enviar agora"**: passar `{ manual: true, groupId: reportGroupId }` para a edge function, e mostrar resultado detalhado (toast com contagem de tarefas enviadas)
- **Seção de Logs**: adicionar abaixo da configuração uma lista dos últimos envios (data, grupo, status, qtd tarefas), consultando `weekly_report_logs`
- **Feedback visual**: após enviar, mostrar badge de sucesso/falha com dados do envio

### Arquivos

| Arquivo | Mudança |
|---|---|
| Migração SQL | Criar tabela `weekly_report_logs` |
| `supabase/functions/send-weekly-task-report/index.ts` | Suporte a envio manual, logs detalhados, inserção na tabela de logs |
| `src/pages/juridico/Tarefas.tsx` | Passar dados ao enviar manualmente, exibir histórico de logs |

