## Problema confirmado

Auditoria em produção mostra **9 lançamentos "pai" duplicados** aparecendo lado a lado com suas parcelas em Receitas Pendentes:

| Cliente | Valor pai (duplicado) | Soma parcelas |
|---|---|---|
| EURICO SARAIVA DE OLIVEIRA | R$ 1.224,00 | 3× R$ 408,00 |
| MATUZALEM SILVA FERREIRA | R$ 2.500,00 | 5× R$ 500,00 |
| IONELE COSTA FERREIRA | R$ 1.621,00 | parcelas somam 1.620,99 |
| JACIANE DOS SANTOS SOUSA | R$ 4.500,00 | parcelas somam 4.500,00 |
| JEAN RIVERES BRAGA QUEIROZ | R$ 1.621,00 (2×) | parcelas somam 1.621,00 |
| LAINE CAROLINA SILVA | R$ 1.621,00 | parcelas somam 1.620,99 |
| OSEIAS BORGES LOPES | R$ 1.842,00 (2×) | parcelas somam 1.842,00 |

Todos vieram do ADVBox: quando o lançamento é parcelado por lá, a API devolve tanto o "cabeça" (valor total) quanto cada parcela — o sync trouxe ambos e não há `parent_lancamento_id` ligando um ao outro.

MARIA DO SOCORRO PANTOJA (R$ 3.100,00 "VALOR TOTAL R$ 7.560,00…") **não é duplicata** — é uma entrada real sem parcelas correspondentes; fica preservada.

## Solução (2 camadas)

### 1. Migração — apagar os 9 pais duplicados existentes

Detecção determinística no SQL, seguida de `DELETE` apenas dos pais que satisfazem TODAS as condições:

- descrição NÃO contém "Parcela X de Y";
- existem ≥2 parcelas (`Parcela N de M`) com mesmo `cliente_nome` e mesma `data_vencimento` do pai;
- soma das parcelas (dessa série) = valor do pai (tolerância R$ 0,05);
- status = `pendente` (não mexer em nada já pago/reconciliado);
- `asaas_charge_id IS NULL` (não apagar nada com boleto emitido).

Antes do `DELETE`, gravar as linhas removidas em `fin_audit_log` com motivo `dedup_pai_parcelas_rodada39` para auditoria/rollback manual.

### 2. Guarda anti-regressão (backend + frontend)

**Backend — trigger `fin_lancamentos_prevent_parent_duplicate`** (BEFORE INSERT):
- se o novo registro veio do ADVBox, não é parcela e já existem parcelas cadastradas com mesmo cliente + mesma data + soma = valor, marca `pendente_sync_advbox = false` e insere com `status='ignorado_duplicata_pai'` (mantém rastreio) ao invés de virar receita pendente.

**Frontend — `consolidarLancamentos.ts`**: filtro final que remove da lista qualquer item onde `!isParcela && cliente + data + valor == soma(parcelas do mesmo cliente com data ≥ data do pai)`. Garante que, mesmo se um pai escapar do backend, ele não aparece na tela.

**Sync `advbox-sync-transactions`**: ao processar cada página, se a transação parece ser "cabeça de série" (tem campo `installments`/`parcels_total > 1` na API) e as parcelas filhas já foram sincronizadas, pular o upsert.

## Validação ao final

- SQL: `SELECT count(*) … WHERE descricao !~ 'Parcela' AND …` = 0 pais duplicados restantes.
- Aba `/financeiro/transacoes` › Pendentes › mês 07/2026: Eurico mostra só 3× R$ 408, Matuzalém só 5× R$ 500, não aparecem mais os R$ 1.224 nem R$ 2.500.
- Total de linhas pendentes cai de 50 para 41 (9 pais removidos).
- MARIA DO SOCORRO PANTOJA continua visível (não é duplicata).
- Rodar `advbox-sync-transactions` manualmente e confirmar que os 9 pais NÃO voltam.

## Não regredir

Rodadas 31–38.1 (autocomplete, sync CPF, ordenação, constraint UNIQUE, reconciliar-status, dedup lógica, telas Inadimplência/Precatórios/Relatório Gerencial, 2ª via boleto, filtros Inadimplência, advbox_push_log, cron reconciliar, botão excluir individual em duplicações, filtro mês em Pendentes, aniversariantes com diagnóstico).

Publica automático ao fim.
