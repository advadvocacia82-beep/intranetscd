

## Plano: Botões de Exportação + Relatório Semanal no WhatsApp (Grupo)

### 1. Adicionar botões Excel e PDF no header das Tarefas

Arquivo: `src/pages/juridico/Tarefas.tsx`

- Adicionar botões "Excel" e "PDF" ao lado do botão "Sincronizar" no header principal
- Usar `exportToCSV` e `exportToPDF` do `@/lib/export-utils` com os dados filtrados
- Colunas: Tarefa, Cliente, Processo, Responsável, Status, Prazo, Observações

### 2. Nova aba "Relatório Semanal" nas Configurações

Arquivo: `src/pages/juridico/Tarefas.tsx`

Na aba Configurações, adicionar uma seção "Relatório Semanal via WhatsApp" com:
- Campo para informar o **ID do grupo** do WhatsApp (Z-API usa o ID do grupo, não número)
- Botão "Buscar Grupos" que chama a Z-API para listar os grupos disponíveis e permite selecionar
- Toggle para ativar/desativar o envio automático
- Botão "Enviar Agora" para teste manual
- O relatório lista: colaboradores com tarefas atrasadas e tarefas a cumprir na semana

### 3. Tabela para salvar configuração do relatório

Migração SQL: criar tabela `weekly_task_report_config` com:
- `id`, `user_id`, `group_id`, `group_name`, `enabled`, `day_of_week` (default 1 = segunda), `time` (default '09:00'), `created_at`, `updated_at`

### 4. Edge Function para enviar relatório

Arquivo: `supabase/functions/send-weekly-task-report/index.ts`

- Busca config ativa da tabela
- Busca tarefas do cache (`advbox_tarefas_cache`) com status pending e deadline próximo/atrasado
- Agrupa por responsável
- Monta mensagem formatada com WhatsApp markdown
- Envia para o grupo via Z-API (`/send-text` para grupo)

### 5. Cron job (pg_cron)

- Agendar execução toda segunda-feira às 09:00 BRT chamando a edge function

### 6. Listar grupos via Z-API

Arquivo: `supabase/functions/zapi-send-message/index.ts`

- Adicionar action `list-groups` que chama `GET /groups` da Z-API e retorna a lista

### Arquivos

| Arquivo | Mudança |
|---|---|
| `src/pages/juridico/Tarefas.tsx` | Botões Excel/PDF no header + seção relatório semanal na aba Config |
| `supabase/functions/zapi-send-message/index.ts` | Nova action `list-groups` |
| `supabase/functions/send-weekly-task-report/index.ts` | Novo — monta e envia relatório |
| Migração SQL | Tabela `weekly_task_report_config` + cron job |

