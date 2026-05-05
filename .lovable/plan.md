# Ajustes do Menu de Lançamentos + Visão Geral Financeira

## O que está OK hoje (manter)
- Página `/financeiro/lancamentos` já existe com KPIs (Receita/Despesa/Pendentes sync), tabela e filtros.
- `NovoLancamentoDialog` já: puxa **clientes** e **processos** do ADVBox local, **categorias** do `fin_categorias`, **centros de custo** do `fin_centros_custo`, gera **cobrança Asaas** (PIX/Boleto) e marca `pendente_sync_advbox=true`.
- Página `/financeiro` (Visão Geral) já mostra **Saldo Asaas** (via `asaas-get-balance`), **Saldo ADVBox do período**, KPIs e filtro de período.

## O que falta (escopo desta onda)

### 1. NovoLancamentoDialog — melhorias
- **Processos filtrados por pessoa selecionada**: quando o usuário escolher uma pessoa (cliente ADVBox), o dropdown de processos deve listar apenas os `advbox_lawsuits` cujo `customer_id` bate com o cliente selecionado. Sem cliente selecionado, manter "todos (até 100)".
- **Criar Centro de Custo inline**: adicionar item "+ Novo centro de custo..." no Select; abre mini-prompt (Input + botão Salvar) que insere em `fin_centros_custo` e seleciona automaticamente.
- **Criar Categoria inline**: idem, item "+ Nova categoria..."; insere em `fin_categorias` com o `tipo` atual (receita/despesa).
- **Destacar geração de boleto/PIX**: o card "Gerar cobrança no Asaas" hoje só aparece para `conta=asaas`. Tornar mais visível com badge "PIX" / "Boleto" e mensagem clara do que será gerado. Sem mudar a lógica.
- **Bug do prefill `defaultTipo`**: hoje o `useEffect` reseta `tipo` para `defaultTipo` toda vez que `open` muda — corrigir para ler o `defaultTipo` apenas na abertura, evitando loops/flicker.

### 2. Página Lançamentos — reposicionamento e nomes
- Mover os botões **"Lançar Receita"** e **"Lançar Despesa"** para a **direita** (header da página, alinhados ao lado direito do título).
- Renomear para **"Nova Receita"** e **"Nova Despesa"**.

### 3. Visão Geral (`/financeiro`) — gráfico Receita vs Despesa com período
- O gráfico de área já existe, mas usa o filtro de período global da página (que tem "Mês Atual", customizado, etc).
- Adicionar um **toggle local** acima do gráfico: **Mês Atual · 6 Meses · Ano**, independente do filtro global do topo, para permitir ver a curva longa sem perder os KPIs filtrados.
- Reusar o componente `FinancialLineChart` que já existe em `src/components/dashboard/FinancialLineChart.tsx` (já tem 1m/6m/1y) ou inline esse padrão dentro do `Financeiro.tsx`.

### 4. Não escopado (já funciona / fora desta onda)
- Sync ADVBox real dos lançamentos manuais: continua marcado `pendente_sync_advbox=true` para sync futura (estratégia confirmada).
- Webhook Asaas e card Saldo Asaas: já entregues nas ondas anteriores.

## Arquivos a editar

| Arquivo | Mudança |
|---|---|
| `src/components/financeiro/NovoLancamentoDialog.tsx` | Filtro de processos por cliente; criar centro/categoria inline; melhorar bloco de cobrança Asaas; corrigir reset do `tipo` |
| `src/pages/financeiro/Lancamentos.tsx` | Header com botões à direita renomeados |
| `src/pages/financeiro/Financeiro.tsx` | Inserir bloco com `FinancialLineChart` (ou equivalente) e seletor 1m/6m/1y |

## Detalhes técnicos

**Filtro de processos por cliente** (em `NovoLancamentoDialog`):
- O state `pessoaNome` será trocado por `{ id, name, advbox_id }` quando o usuário seleciona da lista de `useAdvboxClientsLocal`.
- Filtrar `(lawsuits?.data ?? []).filter(l => !selectedClient || l.customer_id === selectedClient.advbox_id)`.

**Criar centro/categoria inline**:
- Reusar mutações existentes: `useCreateCentroCusto` (já existe em `useFinanceiro.ts`) e um insert direto em `fin_categorias` (`{ nome, tipo }`).
- UI: opção `__new__` no Select abre um pequeno popover com Input + botão "Criar", e ao salvar seleciona o novo registro.

**Reposicionar botões em `Lancamentos.tsx`**:
- O componente `ModulePage` recebe título/descrição. Hoje os botões ficam acima dos KPIs. Mover para um header flex `justify-between`: título à esquerda (já vem do ModulePage), botões em um `<div className="flex justify-end gap-2 mb-4">`.

**Gráfico no `Financeiro.tsx`**:
- O componente `FinancialLineChart` já espera `transactions: any[]` no formato ADVBox (`date_payment`, `entry_type`, `amount`). O `Financeiro.tsx` já normaliza para esse formato em `transactions`. Basta importar e usar:
  ```tsx
  <FinancialLineChart transactions={transactions} isLoading={isLoading} />
  ```
- O componente já tem botões 1m/6m/1y internos, então atende ao requisito sem trabalho adicional.

## Critérios de aceite
- Botões aparecem à direita em `/financeiro/lancamentos` com os nomes "Nova Receita" e "Nova Despesa".
- Ao selecionar um cliente no dialog, o dropdown "Processo" mostra somente processos daquele cliente.
- Selecionar "+ Novo centro de custo..." cria o registro e já o deixa selecionado.
- Selecionar "+ Nova categoria..." cria e seleciona, respeitando o tipo (receita/despesa) ativo.
- Em `/financeiro`, abaixo dos cards de saldo, aparece o gráfico "Evolução Financeira" com toggle 1 mês / 6 meses / 1 ano.
- Receita PIX/Boleto via Asaas continua gerando cobrança e gravando `asaas_charge_id`.
