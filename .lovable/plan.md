# Painel Financeiro estilo ADVBOX

Página única e consolidada que reproduz a tela financeira do ADVBOX (cards, gráfico, filtros, tabela, modal de novo lançamento com geração de boleto/carnê Asaas), reutilizando integrações já existentes no projeto.

## Nova rota

- `/financeiro/painel-advbox` (link no menu Financeiro). Nenhuma página atual é alterada/removida.

## Estrutura visual (componentes novos em `src/components/financeiro/painel/`)

- `PainelCards.tsx` — 3 cards: Saldo, Receita prevista, Despesa prevista (com % vs mês anterior e dropdown de detalhamento por conta).
- `PainelGrafico.tsx` — Recharts BarChart 6 meses, Receitas (azul) x Despesas (vermelho), agrupado por vencimento.
- `PainelFiltros.tsx` — regime (competência/vencimento), mês, ano, tipo, cliente (busca), categoria (multi), status, intervalo de datas, "apenas registro interno", "arquivados".
- `PainelTabela.tsx` — colunas Vencimento/Pagamento/Competência/Lançamento/Boleto/Categoria/Valor/Status/Ações, seleção em lote, paginação, datas vencidas em vermelho, ícone 💳 quando há boleto.
- `BoletoViewer.tsx` — exibido após criar cobrança: botões "Visualizar boleto", "Copiar link", "Enviar por e-mail".
- `PainelAdvboxPage.tsx` — orquestra tudo.

## Modal de novo lançamento

`NovoLancamentoAdvboxDialog.tsx` com lógica condicional completa:

- Tipo (Receita/Despesa/Transferência) controla campos.
- Selects com busca alimentados via `useAdvbox` (customers, lawsuits, categories, cost-centers, banks).
- Máscara monetária via `CurrencyInputBRL` já existente.
- Seção "Repetir": recorrente (semanal/mensal/anual) ou parcelado (2–100, com preview do valor por parcela).
- Seção "Gerar cobrança" aparece só quando Tipo=Receita + Conta=ASAAS + não-interno: escolha Boleto/Cartão.
- Seção "Carnê" aparece quando Parcelado + ASAAS + Boleto.
- Upload de anexos (drag & drop).
- Botão "Salvar dados" azul full-width.

## Integração ADVBOX (via proxy seguro existente)

Extensão de `src/hooks/useAdvbox.ts` (não cria env vars VITE_ADVBOX_*; o token continua no backend):

- `useAdvboxCategories(tipo)` → GET `categories?type=revenue|expense`
- `useAdvboxCostCenters()` → GET `cost-centers`
- `useAdvboxBanks()` → GET `banks`
- `useAdvboxCreateTransaction()` → POST `transactions` (payload conforme spec do usuário)
- `useAdvboxUpdateTransaction()` / `useAdvboxDeleteTransaction()`
- `useAdvboxTransactions` já existe — adicionado suporte a filtros (mês, status, tipo, cliente).

Edge function `advbox-proxy` recebe esses novos endpoints automaticamente (já é genérico via `?endpoint=`).

## Integração ASAAS (nova edge function dedicada)

`supabase/functions/asaas-lancamento-boleto/index.ts`:

- Input: `{ lancamento_id, customer:{name,cpfCnpj,email,phone}, billingType, value, dueDate, description, parcelas?, gerarCarne? }`
- Fluxo:
  1. Upsert customer Asaas (reusa lógica do `asaas_customers`).
  2. Se `parcelas>1` e `gerarCarne` → cria N pagamentos com `externalReference = lancamento_id_parcela_N`; opcional `POST /payments/{id}/sendByEmail`.
  3. Caso contrário cria pagamento único.
  4. Retorna `[{ id, bankSlipUrl, invoiceUrl, status, parcela }]`.
- Valida JWT, CORS, zod no input, usa `ASAAS_API_KEY` já existente.
- Webhook Asaas atual já atualiza `asaas_charges` → status reflete na tabela.

## Persistência dupla (ADVBOX + local)

Ao salvar no modal:

1. POST ADVBOX via proxy → recebe `transaction.id`.
2. INSERT em `fin_lancamentos` (origem='advbox', com `advbox_transaction_id`, `asaas_charge_id` quando houver) para refletir imediato sem aguardar sync.
3. Se cobrança Asaas → invoca edge function e armazena `asaas_charge_id` no lançamento.
4. Invalida queries `["advbox","transactions"]` e `["contas_financeiras"]`.

Migração necessária: adicionar coluna `advbox_transaction_id text` (nullable, unique parcial) em `fin_lancamentos` para idempotência. Sem novas tabelas, sem mudança de RLS.

## Status do lançamento (cor)

Helper `getStatusLancamento({ tipo, dataVencimento, dataPagamento, enableTicket })` → Pendente/Vencido/Recebido/Pago/Boleto Gerado, mapeados para badges (amarelo/vermelho/verde/azul) seguindo a paleta semântica do `index.css` (sem hex hard-coded).

## Regras de negócio implementadas

1. Boleto só quando Receita + ASAAS + `enable_ticket`.
2. Carnê só quando Parcelado + ASAAS + Boleto.
3. "Apenas registro interno" oculta seção Asaas e pula edge function.
4. Categoria recarrega ao trocar Tipo.
5. Conta=Cartão de Crédito mostra "Vencimento da fatura".
6. Defaults: vencimento=hoje, competência=mês/ano atual.
7. Preview "Valor por parcela = total/N" no modal.
8. Datas vencidas vermelhas, ícone 💳 quando há boleto.
9. Real-time: invalida cache do React Query no sucesso (sem reload).

## Design

- Reaproveita tokens semânticos (`bg-card`, `text-destructive`, `bg-primary`) e shadcn (Dialog, Select com Combobox/Command, Table, Tabs, Calendar). Sem hex hard-coded, sem `text-white`.
- Respeita tema claro/escuro existente.
- Layout responsivo desktop/tablet.

## Arquivos

**Novos**

- `src/pages/financeiro/PainelAdvbox.tsx`
- `src/components/financeiro/painel/PainelCards.tsx`
- `src/components/financeiro/painel/PainelGrafico.tsx`
- `src/components/financeiro/painel/PainelFiltros.tsx`
- `src/components/financeiro/painel/PainelTabela.tsx`
- `src/components/financeiro/painel/NovoLancamentoAdvboxDialog.tsx`
- `src/components/financeiro/painel/BoletoViewer.tsx`
- `src/components/financeiro/painel/statusLancamento.ts`
- `supabase/functions/asaas-lancamento-boleto/index.ts`
- Migration: `ALTER TABLE fin_lancamentos ADD COLUMN advbox_transaction_id text` + índice único parcial.

**Editados**

- `src/hooks/useAdvbox.ts` — novos hooks (categories, cost-centers, banks, create/update/delete transaction).
- `src/App.tsx` — registra rota `/financeiro/painel-advbox` dentro do `ProtectedRoute` + `FinancialProtectedRoute`.
- `src/components/layout/AppSidebar.tsx` — adiciona item "Painel ADVBOX" no grupo Financeiro.
- `src/components/help/helpContent.ts` — entrada de ajuda para a nova tela.

## Fora de escopo

- Não altera/remove páginas financeiras atuais.
- Não adiciona env vars `VITE_ADVBOX_TOKEN`/`VITE_ASAAS_TOKEN` no front (seguem no backend).
- Webhook Asaas continua o que já existe.  
Criar um novo módulo financeiro separado chamado “Painel ADVBOX”, sem alterar, remover ou sobrescrever nenhuma página financeira atual.  
  
A nova tela deve ficar na rota:  
  
/financeiro/painel-advbox  
  
Adicionar apenas um novo item no menu Financeiro com o nome “Painel ADVBOX”.  
  
IMPORTANTE:  
Não mexer no financeiro atual.  
Não remover menus existentes.  
Não reaproveitar a rota /financeiro atual.  
Não substituir telas já existentes.  
Criar tudo como módulo novo, isolado e independente.  
  
Implementar exatamente conforme a especificação abaixo: