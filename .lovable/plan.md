

## Plano: Envio de Mensagens de Aniversario via WhatsApp (Z-API)

### Arquitetura

A mensagem sera enviada pela mesma API Z-API ja usada no menu Conversas (`zapi-send-message`). Dois fluxos: manual (botao na pagina) e automatico (edge function + cron).

### 1. Tabela de Log de Envios (migracao)

```sql
CREATE TABLE public.birthday_greetings_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name text NOT NULL,
  client_phone text NOT NULL,
  client_id integer,
  sent_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'sent', -- sent, failed
  error_message text,
  sent_by uuid REFERENCES auth.users(id),
  sent_type text NOT NULL DEFAULT 'manual', -- manual, automatic
  created_at timestamptz DEFAULT now(),
  UNIQUE(client_id, sent_date)
);
ALTER TABLE public.birthday_greetings_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can read birthday logs"
  ON public.birthday_greetings_log FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert birthday logs"
  ON public.birthday_greetings_log FOR INSERT TO authenticated WITH CHECK (true);
```

A constraint `UNIQUE(client_id, sent_date)` impede envio duplicado no mesmo dia.

### 2. Edge Function: `send-birthday-greetings` (automatica)

Nova edge function em `supabase/functions/send-birthday-greetings/index.ts`:

- Busca aniversariantes do dia via proxy ADVBOX (`customers/birthdays`)
- Filtra clientes com `birthdate` = hoje e que tenham `cellphone` ou `phone`
- Verifica no `birthday_greetings_log` se ja foi enviado hoje (evita duplicata)
- Para cada aniversariante pendente:
  - Monta a mensagem padrao substituindo `{{NOME_DO_CLIENTE}}` pelo nome
  - Chama `zapi-send-message` internamente (mesma logica do `send-scheduled-messages`)
  - Registra no log com `sent_type = 'automatic'`
- Configurar `verify_jwt = false` no `config.toml` para permitir chamada via cron

Sera acionada via `pg_cron` diariamente (ex: 8h da manha).

### 3. Atualizar `AdvboxAniversariantes.tsx` (envio manual)

- Adicionar botao "Enviar Parabens" em cada card de aniversariante
- Ao clicar:
  - Verificar se cliente tem telefone (`cellphone` ou `phone`)
  - Verificar se ja foi enviado hoje (consulta `birthday_greetings_log`)
  - Formatar telefone para padrao internacional (55 + DDD + numero)
  - Chamar `zapi-send-message` via `supabase.functions.invoke`
  - Registrar no `birthday_greetings_log` com `sent_type = 'manual'`
  - Exibir toast de sucesso ou erro
- Exibir badge "Enviado" em clientes que ja receberam mensagem hoje
- Adicionar secao "Aniversariantes de Hoje" destacada no topo

### 4. Mensagem Padrao (hardcoded no codigo)

```
Prezado(a) {{NOME_DO_CLIENTE}},

Hoje é um dia especial! 🎉

O escritório SCD Advocacia & Consultoria Jurídica – Dra. Sueli Pereira Dias deseja a você um feliz aniversário, com muita saúde, paz e conquistas.

Conte sempre conosco!

Atenciosamente,

SCD – Sueli Advocacia Individual
```

### 5. Cron Job (pg_cron + pg_net)

SQL para agendar execucao diaria as 8h:
```sql
SELECT cron.schedule(
  'send-birthday-greetings-daily',
  '0 11 * * *', -- 11 UTC = 8h BRT
  $$ SELECT net.http_post(...) $$
);
```

### Arquivos

| Acao | Arquivo |
|------|---------|
| Criar | `supabase/functions/send-birthday-greetings/index.ts` |
| Editar | `src/pages/advbox/AdvboxAniversariantes.tsx` (botao manual + badge enviado) |
| Editar | `supabase/config.toml` — NAO, config.toml e auto-gerenciado |
| Migracao | Tabela `birthday_greetings_log` |
| SQL insert | Cron job via `pg_cron` |

