

## Plano: Automação de Aniversariantes + Alertas ao Escritório + Configuração

### Diagnóstico

O sistema já possui:
- Edge function `send-birthday-greetings` funcional (busca ADVBox, envia via Z-API, loga em `birthday_greetings_log`)
- Página `AdvboxAniversariantes.tsx` com envio manual, histórico e filtros
- Tabela `birthday_greetings_log` com campos completos
- **Falta**: config.toml não registra `send-birthday-greetings`; não há tabela para configurações do escritório (número de alerta); não há envio de alerta ao escritório em caso de falha; não há agendamento automático (cron)

---

### Parte 1 — Tabela de Configuração do Escritório

Criar tabela `system_settings` via migration:
```sql
CREATE TABLE public.system_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value text NOT NULL,
  updated_at timestamptz DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
-- Admins podem ler/escrever, demais authenticated podem ler
```

Inserir valor padrão:
```sql
INSERT INTO system_settings (key, value) VALUES ('office_alert_phone', '');
```

---

### Parte 2 — Atualizar Edge Function `send-birthday-greetings`

- Registrar no `config.toml`
- Incluir clientes SEM telefone nos resultados (status `"no_phone"`) para log completo
- Após processar todos, buscar `office_alert_phone` da tabela `system_settings`
- Se houver falhas e o número estiver configurado, enviar mensagem de alerta via Z-API com resumo:
```
⚠️ Falha no envio de aniversário
Cliente: {{nome}}
Motivo: {{erro}}
Ação necessária: Atualizar cadastro do cliente.
```

---

### Parte 3 — Agendamento Automático (pg_cron)

Configurar cron job diário às 09:00 (horário de Brasília) para invocar a edge function automaticamente via `pg_cron` + `pg_net`.

---

### Parte 4 — Interface: Botão "Configurar Número do Escritório"

Na página `AdvboxAniversariantes.tsx`:
- Adicionar nova tab "Configurações" ou botão/dialog no header
- Campo para inserir/editar número do WhatsApp do escritório
- Salvar em `system_settings` (key: `office_alert_phone`)
- Máscara de telefone
- Exibir badge "Alertas ativos" quando número configurado

---

### Parte 5 — Melhorias na Interface

- Cards de clientes sem telefone: exibir badge vermelha "Sem telefone" + ícone de alerta
- Na aba "Histórico", incluir registros de `no_phone`
- Botão "Executar Envio Automático" para disparar a edge function manualmente (admin)

---

### Arquivos

| Ação | Arquivo |
|------|---------|
| Migration | Criar tabela `system_settings` |
| Editar | `supabase/config.toml` — registrar `send-birthday-greetings` |
| Editar | `supabase/functions/send-birthday-greetings/index.ts` — alertas ao escritório + log clientes sem telefone |
| Editar | `src/pages/advbox/AdvboxAniversariantes.tsx` — config número + botão executar + melhorias visuais |
| SQL (insert) | Configurar cron job diário via `pg_cron` |

