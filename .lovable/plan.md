## Plano: Renomear menu e adicionar módulo de Pagamentos Asaas

### 1. Renomear "Cobranças Asaas" → "Cobranças e Pagamentos Asaas"

Alterar o label em todos os pontos visíveis (a rota `/financeiro/asaas` permanece igual para não quebrar links existentes):

- `src/components/layout/AppSidebar.tsx` — item do menu Financeiro
- `src/pages/financeiro/CobrancasAsaas.tsx` — título da página, breadcrumb, headers de cards e textos relacionados
- Qualquer toast/título dentro do módulo que mencione "Cobranças Asaas"

### 2. Reestruturar a página em abas (Tabs)

Atualmente a página tem 3 abas (Cobranças, Logs, Configurações). Vamos expandir para:

- **Cobranças** (mantém tudo que já existe — KPIs, gráficos, lista, ações WhatsApp)
- **Pagamentos** (novo — visão geral de saldo + lista de pagamentos enviados)
- **Transferências** (novo — TED para contas bancárias)
- **PIX** (novo — envio por chave / QR Code / CPF-CNPJ)
- **Histórico** (novo — unificado de pagamentos/transferências/PIX com filtros)
- **Logs** (mantém + passa a registrar também eventos de pagamentos)
- **Configurações** (mantém — automações, templates, lembretes)

### 3. Backend — novas Edge Functions Asaas

Criar funções dedicadas (consumindo a API real do Asaas com `ASAAS_API_KEY` já cadastrada):

- `asaas-balance` → GET `/finance/balance` (saldo da conta)
- `asaas-create-transfer` → POST `/transfers` (PIX e TED; payload muda conforme `operationType`)
- `asaas-list-transfers` → GET `/transfers` com filtros (período, status, tipo)
- `asaas-get-transfer` → GET `/transfers/{id}` (status, comprovante)
- `asaas-pix-qrcode-decode` → POST `/pix/qrCodes/pay` (pagar via copia-e-cola/QR)
- `asaas-sync-transfers` (cron) → sincroniza status periodicamente

Todas com:
- Validação JWT em código (`getUser`)
- Validação Zod do payload (chave PIX, CPF/CNPJ, agência, conta, valor)
- CORS padrão
- Persistência em tabela local + log

### 4. Banco de dados — novas tabelas

Migration criando:

- `asaas_transfers`
  - tipo (`PIX` | `TED` | `INTERNAL`)
  - subtipo PIX (`KEY` | `QRCODE` | `CPF` | `MANUAL`)
  - destinatário (nome, CPF/CNPJ, banco, agência, conta, chave PIX)
  - valor, descrição
  - status (`PENDING` | `DONE` | `FAILED` | `CANCELLED`)
  - asaas_transfer_id, comprovante (URL/JSON)
  - created_by (user_id), timestamps
- `asaas_payment_logs`
  - tipo de evento, transfer_id, usuário, payload, erro, status
- RLS: somente usuários com acesso financeiro (`has_financial_access`); operações de envio restritas a `financial_role IN ('operator','manager')`

### 5. Frontend — componentes novos

Em `src/components/financeiro/`:

- `PaymentsBalanceCard.tsx` — saldo Asaas em destaque
- `NewPixDialog.tsx` — formulário PIX (chave / QR / CPF) com máscara e validação
- `NewTedDialog.tsx` — formulário TED (banco, agência, conta, titular, CPF/CNPJ)
- `TransfersTable.tsx` — lista com filtros (status, tipo, período, cliente)
- `TransferReceiptDialog.tsx` — visualizar/baixar/copiar comprovante
- `PaymentLogsPanel.tsx` — logs detalhados (data, usuário, valor, destinatário, tipo, status, erro)

Hook novo `src/hooks/useAsaasPayments.ts` para invocar as edge functions e React Query.

### 6. Filtros e UX

Filtros consistentes em Pagamentos / Transferências / Histórico:
- Status: Pago / Pendente / Cancelado / Falhou
- Tipo: PIX / TED
- Período (presets + custom)
- Cliente / destinatário (busca textual)

KPIs no topo da aba Pagamentos: Saldo, Total enviado no mês, Pendentes, Falhas.

### 7. Segurança

- Todos os envios passam por confirmação modal com resumo
- Logs imutáveis (sem update/delete via RLS)
- Edge functions validam JWT + role financeira antes de chamar Asaas
- Chave Asaas continua exclusivamente em secret (nunca exposta ao client)

### 8. Garantias de não-regressão

- Rota `/financeiro/asaas` inalterada
- Tabelas existentes (`asaas_charges`, `asaas_collection_settings`, `asaas_collection_templates`, `asaas_collection_messages`) intocadas
- Cron `asaas-collection-cron` e `asaas-sync-charges` continuam funcionando
- Z-API/WhatsApp para cobranças permanece igual

### Detalhes técnicos resumidos

```text
Página /financeiro/asaas
└── Tabs
    ├── Cobranças      (existente, sem mudança funcional)
    ├── Pagamentos     (saldo + ações rápidas)
    ├── Transferências (TED)
    ├── PIX            (chave/QR/CPF)
    ├── Histórico      (unificado + filtros)
    ├── Logs           (cobranças + pagamentos)
    └── Configurações  (existente)
```

API Asaas usada (produção/sandbox conforme `ASAAS_API_KEY`):
`/transfers`, `/transfers/{id}`, `/finance/balance`, `/pix/qrCodes/pay`.

### Pergunta antes de implementar

A API de Pagamentos/Transferências do Asaas exige que sua **conta Asaas tenha saldo e o módulo de transferências habilitado** (algumas contas precisam liberar PIX OUT/TED com a Asaas). Confirma que a conta Asaas vinculada à `ASAAS_API_KEY` já tem esse recurso ativo? Se ainda não estiver, eu sigo com a implementação completa e as chamadas retornarão erro até a liberação — ok assim?
