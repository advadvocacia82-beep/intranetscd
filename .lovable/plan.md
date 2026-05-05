
# Lançamentos: corrigir sync ADVBox e adicionar Editar/Excluir

## Diagnóstico (verificado agora no banco)

Você criou um teste parcelado para **LEONARDO RIBEIRO DE ARAUJO** (2x R$ 1.030,00). Estado atual no banco:

- Os 2 registros foram criados em `fin_lancamentos` corretamente.
- `pendente_sync_advbox = true`, `advbox_transaction_id = null`, `sync_error = null`, `sync_attempted_at = null`.
- **A Edge Function `push-advbox-transaction` nunca chegou a rodar** (sem logs, sem `sync_attempted_at`).
- Mapeamentos no banco: 52 categorias, 23 responsáveis, **0 centros de custo, 0 contas bancárias** — e **nenhum** com `advbox_id` preenchido (filled=0/0).

Conclusão: a chamada de sync no `NovoLancamentoDialog` está falhando silenciosamente (provavelmente porque a invocação em background é disparada e a UI fecha antes; ou erro de invoke não logado). Além disso, mesmo se tivesse rodado, **não havia mapeamentos preenchidos**, então tudo cairia em "pending".

E o segundo problema: **a tela `/financeiro/lancamentos` não tem botão de editar nem excluir** — só lista.

## O que vou fazer

### 1. Garantir que a sync ADVBox dispare e seja visível

- Em `NovoLancamentoDialog.tsx`:
  - Aguardar `await` na invocação `push-advbox-transaction` (em vez de fire-and-forget) para capturar erros e mostrar toast com motivo real.
  - Adicionar `console.log` antes/depois com os IDs e a resposta.
  - Manter `pendente_sync_advbox: true` no insert inicial (já está) — a função flipa para `false` quando o POST ao ADVBox retorna 2xx.

- Em `push-advbox-transaction/index.ts`:
  - Logar payload enviado e resposta crua do ADVBox (status + body) para todo lançamento.
  - Quando faltarem mapeamentos, retornar a lista de `missing` no JSON da resposta para o dialog mostrar exatamente o que falta.

- Adicionar botão **"Reenviar para ADVBox"** por linha na tabela de Lançamentos quando `pendente_sync_advbox = true` (chama a mesma Edge Function só com aquele id).

### 2. Adicionar Editar e Excluir na tela de Lançamentos

Em `src/pages/financeiro/Lancamentos.tsx`, adicionar coluna **"Ações"** na tabela com:

- **Editar** (ícone lápis): abre um novo `EditarLancamentoDialog` (criado novo, mais simples que o "Novo") com os campos: tipo, valor, data_vencimento, data_pagamento, status, categoria, cliente_nome, descrição, observações, forma_pagamento.
  - Ao salvar: `UPDATE fin_lancamentos`. Se `advbox_transaction_id` existir, marcar `pendente_sync_advbox = true` e re-disparar `push-advbox-transaction` para refletir no ADVBox (a função já trata update vs create; vou ajustar para fazer `PUT /transactions/{id}` quando `advbox_transaction_id` existir).
- **Excluir** (ícone lixeira): `AlertDialog` de confirmação. Ao confirmar:
  - Soft-delete: `UPDATE fin_lancamentos SET status='cancelado'` (mantém histórico e auditoria).
  - Opção "Excluir definitivamente" (apenas para admin): `DELETE FROM fin_lancamentos WHERE id=...`.
  - Se tiver `advbox_transaction_id`, avisar no toast: "Cancelado no Intranet — exclua manualmente no ADVBox" (ADVBox API de DELETE pode não estar habilitada; faço isso conservador).

### 3. Avisos de UX

- KPI "Pendentes sync ADVBox" (já existe) continua mostrando o número.
- Quando `sync_error` existir, mostrar tooltip no badge "Pendente" da coluna Sync com a mensagem do erro.

## Arquivos afetados

- `src/components/financeiro/NovoLancamentoDialog.tsx` — await + logs no push
- `src/components/financeiro/EditarLancamentoDialog.tsx` — **novo**
- `src/pages/financeiro/Lancamentos.tsx` — coluna Ações (editar, excluir, reenviar) + tooltip de erro
- `supabase/functions/push-advbox-transaction/index.ts` — logs + suporte a UPDATE quando `advbox_transaction_id` já existe + retornar `missing` no JSON
- (sem migrations: tabela `fin_lancamentos` já tem todas as colunas necessárias)

## Como você vai testar depois

1. Vá em **Financeiro › Sync ADVBox › Mapeamento** e preencha pelo menos: a categoria que você usou, o responsável, e crie/preencha um centro de custo e uma conta bancária com os IDs do ADVBox.
2. Clique em **"Reenviar pendentes"** — o teste do Leonardo deve ir para o ADVBox e o badge virar "OK" verde.
3. Faça novo lançamento — deve aparecer "OK" imediatamente (ou erro detalhado no toast se algum mapeamento ainda faltar).
4. Edite e exclua um lançamento de teste para validar os botões.
