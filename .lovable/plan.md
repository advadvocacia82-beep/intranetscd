# Plano — Cobranças Asaas + Cobrança automática WhatsApp + UI

Hoje a tela `/financeiro/asaas` só lê `asaas_charges` (banco local) e depende do webhook para popular. Não há sync ativo puxando do Asaas, nem disparo automático de WhatsApp por vencimento. O plano cobre os 6 pontos pedidos.

## 1. Sync ativo com a API do Asaas

Nova edge function `asaas-sync-charges`:
- Faz `GET /v3/payments?limit=100&offset=...` paginando até trazer tudo (filtra por `dateCreated[ge]` dos últimos 180 dias para evitar peso desnecessário; configurável).
- Para cada pagamento, faz `upsert` em `asaas_charges` por `asaas_id` (mesmo shape que o webhook já usa).
- Para PIX/UNDEFINED ainda sem `pix_qr_code`, busca `/payments/{id}/pixQrCode` para preencher.
- Recalcula status local conforme retorno (PENDING/RECEIVED/CONFIRMED/OVERDUE/REFUNDED…).
- Retorna `{ ok, fetched, upserted, errors }`.

Botão "Atualizar" da tela passa a chamar `asaas-sync-charges` antes de recarregar a lista (mostra toast com total sincronizado). Mantém `asaas-list-charges` para a leitura.

## 2. Cobrança automática WhatsApp por vencimento

Nova edge function `asaas-collection-cron` (executada via `pg_cron` diariamente às 9h):
- Sincroniza primeiro (chama internamente o sync acima ou refaz fetch enxuto).
- Seleciona em `asaas_charges`:
  - **Vencendo hoje** + status `PENDING`/`UNDEFINED` → mensagem inicial amigável.
  - **Vencidas há 1, 3, 7 dias** + status `OVERDUE` → mensagem de lembrete escalonando o tom.
- Para cada cobrança elegível, envia via Z-API (reaproveitando `send-collection-message` ou inline) incluindo:
  - Nome do cliente, valor, vencimento.
  - `invoice_url` (boleto/PIX) — link clicável.
  - `pix_qr_code` (copia-e-cola) quando billing_type for PIX.
- Registra envio em nova tabela `asaas_collection_messages` (charge_id, tipo `INITIAL`/`REMINDER_D1`/`REMINDER_D3`/`REMINDER_D7`, status, sent_at) para idempotência — não dispara duas vezes o mesmo tipo na mesma cobrança.

Mensagens (templates em PT-BR, editáveis):
- **Inicial (vencimento = hoje)**: saudação + valor + link.
- **Lembrete D+1 / D+3**: "Identificamos atraso…" + valor + link.
- **Lembrete D+7**: tom mais formal pedindo regularização.

Botão manual "Cobrar via WhatsApp" no detalhe da cobrança permite forçar envio.

## 3. Nova cobrança (manual)

A modal "Nova cobrança" já existe e cria via `asaas-create-charge`. Ajustes mínimos:
- Após criar, abre automaticamente o detalhe (com link/QR) e oferece botão "Enviar agora via WhatsApp" se `customer_phone` estiver preenchido.

## 4. Design do menu

Repaginar `CobrancasAsaas.tsx` mantendo a paleta do projeto (semantic tokens):
- KPIs em cards com ícones e barras de progresso (Recebido/Pendente/Em atraso).
- Donut chart (recharts, monotone) com proporção dos 3 status.
- Linha do tempo de "vencimentos próximos 7 dias".
- Tabela com linhas coloridas sutis no status (verde/amarelo/vermelho), ações inline (copiar link, abrir boleto, enviar WA).
- Botões "Atualizar" (com spinner) e "Nova cobrança" destacados.

## 5. Cron diário

Migration:
- Cria tabela `asaas_collection_messages` com RLS (admin/financeiro veem; insert via service role).
- Habilita `pg_cron` + `pg_net` (já habilitados provavelmente — verificar).
- Insere via `supabase--insert` (não migration, por conter URL+anon key) o cron `0 12 * * *` UTC (= 9h BRT) chamando `asaas-collection-cron`.
- Cron secundário a cada 4h chamando `asaas-sync-charges` para manter status fresco (independe do webhook).

## 6. Mensagens personalizadas

Templates ficam num arquivo `supabase/functions/_shared/asaas-templates.ts` para reuso e fácil edição. Variáveis: `{{nome}}`, `{{valor}}`, `{{vencimento}}`, `{{link}}`, `{{pix}}`.

## Arquivos

**Novos:**
- `supabase/functions/asaas-sync-charges/index.ts`
- `supabase/functions/asaas-collection-cron/index.ts`
- `supabase/functions/_shared/asaas-templates.ts`
- Migration: tabela `asaas_collection_messages` + RLS.

**Editados:**
- `src/pages/financeiro/CobrancasAsaas.tsx` (UI + chamada do sync + botão WA no detalhe).
- `supabase/config.toml` (declarar novas functions com `verify_jwt` adequado — sync exige JWT, cron público sem JWT).

## Dependências já prontas
- `ASAAS_API_KEY`, `ZAPI_*`, `SUPABASE_SERVICE_ROLE_KEY` configurados.
- Webhook Asaas continua funcionando em paralelo (sync é redundância/recuperação).

Posso seguir com a implementação?
