

## Plano: Ajustes Financeiro + Filtros por Período + Cobrança Automática ADVBox

### Diagnóstico

O módulo financeiro (`Financeiro.tsx`) já puxa dados reais do ADVBox via `useAdvboxAllTransactions`, mas:
1. **KPIs e gráficos usam TODAS as transações** — sem filtro por período selecionável
2. **Gráfico de status** só tem 2 categorias (Pagas/Pendentes) — falta "Atrasado"
3. **Cobrança automática** (`GestaoCobrancas.tsx`) funciona apenas com dados locais (Supabase `contas_financeiras`) — sem integração com ADVBox para puxar contas em atraso da API
4. **Não há envio automático de cobrança** via WhatsApp/Z-API

---

### Parte 1 — Filtro por Período no Financeiro

Adicionar estado `period` com opções: `mes_atual` (padrão), `90_dias`, `6_meses`, `personalizado`. Todos os cálculos (KPIs, gráficos, tabela de atraso) filtram transações pelo período selecionado. Botões de seleção no header da página + DatePicker para período personalizado.

**Arquivo:** `src/pages/financeiro/Financeiro.tsx`

---

### Parte 2 — Gráficos Estilo Fintech

**Gráfico 1 (principal):** Trocar BarChart por AreaChart com gradientes (estilo já usado em `FinancialLineChart.tsx`). Linhas suaves para Receita, Despesa e Saldo. Botões de período integrados.

**Gráfico 2 (Status):** Expandir PieChart para 4 categorias:
- Paga (verde)
- Pendente (amarelo) 
- Atrasada (laranja — `date_due < today && !date_payment`)
- Cancelada (cinza)

**Arquivo:** `src/pages/financeiro/Financeiro.tsx`

---

### Parte 3 — Contas em Atraso com Dados ADVBox

Na seção "Pagamentos em Atraso", já existem dados corretos filtrados do ADVBox. Melhorar exibindo:
- Nome do cliente, valor, dias de atraso
- Botão "Cobrar" individual que abre dialog de envio de mensagem via WhatsApp (Z-API)
- Botão "Cobrar Todos" para envio em lote

**Arquivo:** `src/pages/financeiro/Financeiro.tsx`

---

### Parte 4 — Envio de Cobrança via WhatsApp

Criar edge function `send-collection-message` que:
- Recebe `phone`, `clientName`, `amount`, `dueDate`
- Monta mensagem padronizada de cobrança
- Envia via Z-API (mesma lógica do `zapi-send-message`)
- Loga resultado em `birthday_greetings_log` ou nova tabela `collection_logs`

Criar tabela `collection_logs` para registrar envios de cobrança.

Na interface, adicionar:
- Dialog com preview da mensagem antes de enviar
- Feedback visual (toast) de sucesso/erro
- Histórico de cobranças enviadas

**Arquivos:**
- Migration: tabela `collection_logs`
- `supabase/functions/send-collection-message/index.ts`
- `src/pages/financeiro/Financeiro.tsx` — botões e dialogs de cobrança

---

### Resumo de Arquivos

| Acao | Arquivo |
|------|---------|
| Reescrever | `src/pages/financeiro/Financeiro.tsx` — filtros, gráficos fintech, cobranças |
| Criar | `supabase/functions/send-collection-message/index.ts` — envio Z-API |
| Migration | Tabela `collection_logs` |
| Editar | `supabase/config.toml` — registrar nova function |

