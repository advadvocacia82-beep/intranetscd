# Unificação de Lançamentos + Integração ADVBox/Asaas

## Resumo do que muda para você

1. **Menu Financeiro fica mais enxuto**: somem "Contas a Pagar" e "Contas a Receber". Tudo passa a ser feito em **Lançamentos**, com a chave "A Receber" / "A Pagar" dentro do próprio formulário.
2. **Tela de Novo Lançamento ajustada**:
  - O seletor de conta passa a mostrar só **ADVBox** (e Dinheiro/Cartão) — sem mais "DV Box" duplicado.
  - **Processo** aparece como `Nome do Cliente — nº CNJ formatado`, e quando você escolhe um cliente só lista os processos daquele cliente.
  - **Categorias** e **Centros de Custo** vêm do ADVBox (com cache local). Você pode criar novos direto no formulário (ficam marcados para sincronizar com ADVBox depois).
  - Em **Receita** aparece bem destacado o bloco "Gerar boleto/carnê via Asaas" (com escolha PIX, Boleto único ou Carnê parcelado).
  - Em **Despesa** o bloco de cobrança Asaas é escondido — despesa só registra, nunca gera boleto.
3. **Visão Geral (`/financeiro`)**: o gráfico Receita vs Despesa já existe mas fica mais óbvio o seletor **Mês Atual / 6 Meses / Ano**, e os cards de Saldo Asaas + Saldo ADVBox + Receita + Despesa ficam agrupados no topo.

---

## Detalhes técnicos

### 1. `src/components/layout/AppSidebar.tsx`

Remover do bloco Financeiro:

- `{ label: "Contas a Pagar", path: "/financeiro/pagar" }`
- `{ label: "Contas a Receber", path: "/financeiro/receber" }`

Manter as rotas em `App.tsx` (para não quebrar links externos), mas tirar do menu.

### 2. `src/components/financeiro/NovoLancamentoDialog.tsx`

**Conta/Cartão**: remover label "DV Box" — ficar só `ASAAS`, `ADVBox`, `Dinheiro`, `Cartão`. O label do item `advbox` passa a ser apenas "ADVBox".

**Toggle "A Receber / A Pagar"**: já existe via `tipo` (Receita/Despesa). Renomear visualmente para deixar claro:

- Receita = "A Receber" (gera boleto/carnê opcionalmente)
- Despesa = "A Pagar" (registro local + sync ADVBox, sem cobrança)

**Bloco Asaas condicional**: a variável `precisaCobrancaAsaas` já só ativa quando `tipo === "receita"`. Confirmar que para despesa o card "Gerar cobrança Asaas" some completamente. Adicionar a opção **"Carnê parcelado"** ao lado de PIX/Boleto, controlada por `installment_count` (já suportada pela edge `asaas-create-charge`).

**Processo com nome+CNJ**: hoje o `<SelectItem>` mostra só `l.title || l.advbox_id`. Mudar para:

```tsx
{l.customer_name ?? selectedClient?.name} — {formatCNJ(l.cnj_number) ?? l.title ?? `#${l.advbox_id}`}
```

usando `formatCNJ` de `src/lib/cnj-parser.ts` (já existe). Filtro por `customer_id` já está implementado.

**Categorias e Centros de Custo do ADVBox**:

- Criar hooks `useAdvboxCategoriesLocal()` e `useAdvboxCostCentersLocal()` que leem das tabelas `advbox_categories` / `advbox_cost_centers` se existirem; senão, fallback nas tabelas locais `fin_categorias` / `centros_custo` atuais.
- Verificar via `supabase--read_query` se essas tabelas ADVBox existem; se não, precisamos migration nova para criá-las + edge function `advbox-sync-categories` (similar aos demais sync). Caso o usuário prefira pular ADVBox sync por ora, mantém o hook local atual e marca categoria/centro novos como `pendente_sync_advbox=true`.
- Inline-create já implementado — só ajustar para também marcar `pendente_sync_advbox=true` no insert.

**Reset de form**: já corrigido (useEffect só lê `defaultTipo` na abertura). Manter.

### 3. `src/App.tsx`

Manter as rotas `/financeiro/pagar` e `/financeiro/receber` apontando para os componentes existentes (compatibilidade), mas elas saem do menu. Adicionar um redirect opcional para `/financeiro/lancamentos?tipo=despesa` e `?tipo=receita` se preferirmos remover de vez — confirmar com você antes.

### 4. `src/pages/financeiro/Financeiro.tsx`

- Reordenar: cards de Saldo (Asaas + ADVBox) → cards KPI (Receita/Despesa/Saldo/Em atraso) → **gráfico Receita vs Despesa** com toggle 1m/6m/1y (componente `FinancialLineChart` já tem isso embutido).
- Garantir que o gráfico use **todos os dados** (`transactions`), independente do filtro de período do topo, para a curva longa fazer sentido.

### 5. Edge function (sem alteração obrigatória)

A `asaas-create-charge` já aceita `installment_count` + `installment_value`. Só precisamos passar esses campos do dialog quando o usuário escolher "Carnê".

---

## Pergunta antes de implementar

**Categorias e Centros de Custo do ADVBox**: hoje não existe sync dessas duas entidades (só clientes, processos, tarefas, movimentos, transações). Para puxar do ADVBox precisaríamos:

- (A) criar 2 tabelas + 2 edge functions de sync (trabalho médio, ~1h);
- (B) manter o que já existe (tabelas `fin_categorias` / `centros_custo` locais) e só marcar `pendente_sync_advbox=true` para envio futuro.

A opção (B) é o que está implementado hoje e é mais rápida. A (A) é o ideal de longo prazo. Posso seguir com (B) agora e deixar (A) para próxima onda — se preferir (A) já me avise.

---

## Arquivos a editar


| Arquivo                                              | Mudança                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `src/components/layout/AppSidebar.tsx`               | Remover "Contas a Pagar" e "Contas a Receber" do menu                                                                    |
| `src/components/financeiro/NovoLancamentoDialog.tsx` | Conta sem "DV Box"; processo `cliente — CNJ`; opção Carnê; despesa esconde Asaas; flag pendente_sync nas criações inline |
| `src/pages/financeiro/Financeiro.tsx`                | Reordenar cards + gráfico em destaque                                                                                    |


## Critérios de aceite

- Menu Financeiro não mostra mais "Contas a Pagar" nem "Contas a Receber".
- Novo Lançamento: campo Conta lista só ASAAS / ADVBox / Dinheiro / Cartão.
- Selecionar cliente filtra processos; cada processo aparece como "exibido deve mostrar:  
 - **Número do processo**: Como **0800008-76.2022.8.10.0079**.  
 - **Nome do cliente**: Como  **CARLIANE DA SILVA VALE**.  
 - **Tipo de ação**: Como **AÇÃO DE ALIMENTOS** (se aplicável).  
 - **Status do processo**: Como **Sentença** ou outro status relevante.
- Aba Receita mostra bloco Asaas com PIX / Boleto / Carnê; aba Despesa não mostra esse bloco.
- Visão Geral mostra cards Asaas+ADVBox no topo, gráfico Receita vs Despesa logo abaixo com toggle 1m/6m/1y.   
ajusta para aparecer saldo do assas em visao geral 