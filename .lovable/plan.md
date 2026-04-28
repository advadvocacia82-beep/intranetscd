
# Integração Asaas — Cobranças Completas (Produção)

Apenas ambiente de produção. Sem alternância sandbox/produção (simplifica tudo).

## Ordem de execução

### Etapa 1 — Criar infraestrutura (eu faço)
Crio banco de dados e edge function de webhook **antes** de pedir os secrets. Assim a URL do webhook já existe pronta para você colar no Asaas.

**Banco de dados (migration):**
- `asaas_charges` — espelho das cobranças
  - id Asaas, cliente (nome/cpf/email/telefone), valor, vencimento
  - status (PENDING, RECEIVED, OVERDUE, REFUNDED, etc.)
  - billing_type (BOLETO, PIX, CREDIT_CARD)
  - link de pagamento, linha digitável boleto, QR code PIX
  - vínculo opcional com cliente interno e fatura
  - data de pagamento, valor pago
- `asaas_webhook_events` — log de eventos recebidos (idempotência por event_id)
- RLS: leitura/criação restrita a quem tem `has_financial_access`; webhook escreve via service role

**Edge function pública:**
- `asaas-webhook` (verify_jwt = false) — apenas o esqueleto que recebe eventos. Vai validar o token quando você me passar.

### Etapa 2 — Você configura no Asaas
Te entrego a URL pronta:
```
https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/asaas-webhook
```

No painel Asaas → Integrações → Webhooks:
1. Cole a URL acima
2. Defina um Token de autenticação (string aleatória que você inventa, ex: `scd-asaas-prod-2026-xK9pLm3n`)
3. Marque os eventos: PAYMENT_CREATED, PAYMENT_RECEIVED, PAYMENT_CONFIRMED, PAYMENT_OVERDUE, PAYMENT_DELETED, PAYMENT_REFUNDED
4. Ative o webhook

### Etapa 3 — Você me envia 2 valores
Eu te peço via formulário seguro:
- `ASAAS_API_KEY` — sua chave de produção (Painel Asaas → Integrações → API)
- `ASAAS_WEBHOOK_TOKEN` — o token que você definiu na Etapa 2

### Etapa 4 — Construo o resto (eu faço)
**Edge functions:**
- `asaas-create-charge` — cria cobrança (BOLETO/PIX/CREDIT_CARD) com auto-criação de cliente Asaas a partir do CPF
- `asaas-list-charges` — lista com filtros (status, período, cliente)
- `asaas-get-charge` — detalhe + resync com Asaas
- `asaas-webhook` (completo) — valida header `asaas-access-token` contra `ASAAS_WEBHOOK_TOKEN`, atualiza `asaas_charges`, registra em `asaas_webhook_events`

**Frontend (Módulo Financeiro → nova aba "Cobranças Asaas"):**
- KPIs: a receber (mês), recebido (mês), vencido
- Filtros: status, período (default Mês Atual), busca por cliente/CPF
- Tabela: cliente, valor, vencimento, status colorido, método, ações
- Botão "Nova cobrança": modal com cliente, valor, vencimento, método, descrição
- Ações por linha: copiar link de pagamento, abrir no Asaas, ressincronizar status, estornar
- Estilo fintech (rounded-2xl, badges coloridos), respeitando Verde/Amarelo dos status financeiros

**Permissões:**
- Visualizar: `financial_role` viewer+
- Criar/estornar: operator+
- Configuração: admin

**Módulo no sidebar:**
- Adicionar entrada `cobrancas-asaas` em `system_modules` para ficar togglável no admin

## Detalhes técnicos

- Base URL: `https://api.asaas.com/v3`
- Auth: header `access_token: {ASAAS_API_KEY}` em todas as chamadas
- Webhook: validar header `asaas-access-token` igual a `ASAAS_WEBHOOK_TOKEN`; sempre responder HTTP 200 mesmo em duplicidade (Asaas reenvia se receber erro)
- Idempotência: índice único em `asaas_webhook_events.event_id`
- Logs detalhados (memory: Debug Guidelines)

## O que NÃO entra agora
- Disparo automático no WhatsApp (fica para iteração futura)
- Visibilidade no Portal do Cliente (fica para iteração futura)
- Conciliação automática com receitas ADVBox (fica para iteração futura)

## Próximo passo após aprovação
Executo Etapa 1 (migration + esqueleto do webhook). Depois te confirmo que a URL está ativa para você cadastrar no Asaas.
