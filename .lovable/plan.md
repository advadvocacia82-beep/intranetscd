## Diagnóstico (com evidências reais)

A tela **Lançamentos** está salvando normalmente no banco (`fin_lancamentos`) — checado: os 5 últimos lançamentos manuais (de 13/05 a 22/05) estão lá. O problema é a **sincronização com o ADVBox**, que é a fonte usada pela tela **Cobranças** (`GestaoCobrancas` lê via `useAdvboxAllTransactions`).

Todos os lançamentos manuais recentes têm:
- `pendente_sync_advbox = true`
- `advbox_transaction_id = null` (nunca chegou no ADVBox)
- `sync_error = ADVBox 422: "cost_centers_id required"`

### Causa raiz

1. No diálogo **Novo Lançamento**, o campo **Centro de Custo** é opcional.
2. Quando o usuário não escolhe, a função `push-advbox-transaction` envia o payload **sem** `cost_centers_id`.
3. O ADVBox rejeita com erro 422 → o lançamento fica eternamente "pendente" e nunca aparece em Cobranças.
4. Hoje a função trata "cost center ausente" só como *warning*, não como *blocker*, então a Sueli nem é alertada na hora do submit.

Os 11 centros de custo já estão mapeados no `advbox_cost_centers_map` (ex.: `GERAL → 36161`, `ADMINISTRATIVO → 37487`, etc.), então o fix é só usar um deles como padrão.

## Correção (escopo mínimo, só pra desbloquear)

### 1. `supabase/functions/push-advbox-transaction/index.ts` — fallback automático
Se o lançamento chegar sem `centro_custo_id` e sem `advbox_cost_center_id`, usar o centro de custo **GERAL** (advbox_id `36161`) como padrão automático antes de montar o payload. Isso garante que o ADVBox aceite todo lançamento, mesmo quando a Sueli esquecer de marcar.

- Após o push bem-sucedido com fallback, atualizar o próprio `fin_lancamentos` com `advbox_cost_center_id = 36161` pra ficar consistente.
- Logar `[push-advbox] fallback CC=GERAL` quando usar o default.

### 2. Reprocessar a fila atravancada
Após deploy, chamar a função uma vez passando os IDs dos 5 lançamentos pendentes (já levantados na auditoria) pra eles aparecerem imediatamente em Cobranças sem precisar mexer um por um.

### 3. `src/components/financeiro/NovoLancamentoDialog.tsx` — aviso opcional
Adicionar um pequeno texto de ajuda embaixo do select de Centro de Custo: *"Se deixar em branco, será classificado como GERAL no ADVBox."* — pra Sueli entender o comportamento. Sem mudar a lógica nem tornar obrigatório.

## O que NÃO vou fazer

- Não vou mexer no schema do banco (tabelas e RLS estão OK).
- Não vou alterar a tela Cobranças (ela está correta — só está vazia porque o ADVBox não recebe os dados).
- Não vou mexer em outras funções de sync (asaas, lawsuits, etc.).

## Verificação pós-fix

1. Deploy de `push-advbox-transaction`.
2. Reprocessar os 5 lançamentos pendentes via `supabase.functions.invoke`.
3. Conferir no banco: `SELECT advbox_transaction_id FROM fin_lancamentos WHERE id IN (...)` — devem ter ID preenchido.
4. Abrir `/financeiro/cobrancas` → eles devem aparecer na lista (após o próximo refresh do cache ADVBox).
