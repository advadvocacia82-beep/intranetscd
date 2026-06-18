## Escopo
Mexer **apenas** em `/financeiro/painel-advbox`. Não toco em Financeiro Principal, RPV, Precatório, Cobranças Asaas, hooks compartilhados ou cálculos.

## Parte 1 — Correções de fluxo no Novo Lançamento

Arquivo: `src/components/financeiro/painel/NovoLancamentoAdvboxDialog.tsx`

1. **Duplicidade definitiva**
   - Antes de criar a cobrança Asaas, capturar timestamp `tBefore = new Date().toISOString()`.
   - Após receber `asaas_charge_id`, fazer dedupe ampliado:
     - Apagar registros `origem='asaas'` com mesmo `asaas_charge_id`.
     - Apagar registros `origem='asaas'` criados após `tBefore` que apontem para o mesmo `customer_id` Asaas e valor — cobrindo o caso em que o trigger insere antes do nosso update.
   - Após dedupe, vincular `asaas_charge_id` ao lançamento ADVBOX em uma única linha.
   - Contabilizar e exibir `duplicadosRemovidos` no diagnóstico.

2. **Validação de valor**
   - Logar no console o valor recebido pelo Asaas (`value` enviado e `value` retornado).
   - Garantir que `parseBRL(valor)` está produzindo o número correto antes de enviar (já está, mas adicionar guard `if (valorTotal <= 0) abort`).
   - Adicionar bloco de diagnóstico mostrando: valor digitado, valor enviado ADVBOX, valor enviado Asaas, valor retornado Asaas — para auditoria visual.

3. **Abertura automática do boleto**
   - Já existe `window.open` — adicionar fallback robusto:
     - Tentar `window.open` imediatamente após `await` (mesmo gesto do usuário ainda é válido em browsers modernos).
     - Se `window.open` retornar `null` (popup bloqueado), mostrar toast destacado **"Clique aqui para abrir o boleto"** com `action` clicável no toast (sonner action).
   - Mostrar no painel de resultado um botão grande **"Imprimir boleto agora"** que faz `window.open(...)` + `window.print()` via novo tab.

4. **Único lançamento consolidado por cobrança**
   - Após o salvamento, fazer um `SELECT count(*) FROM fin_lancamentos WHERE asaas_charge_id = ?` e exibir no diagnóstico ("Lançamentos por cobrança: 1 ✓").

## Parte 2 — Ações de linha na tabela (Painel ADVBOX → Dashboard e Transações)

Arquivo: `src/pages/financeiro/PainelAdvbox.tsx` (LancamentosTable)

Adicionar coluna **Ações** com 3 botões `icon-only` por linha:
- 👁 **Visualizar boleto** — abre `boleto_url`/`invoice_url`/`bank_slip_url` em nova aba; oculto se não houver.
- ✏️ **Editar** — abre `EditarLancamentoDialog` (já importado).
- 🗑 **Excluir** — abre `AlertDialog` de confirmação e deleta de `fin_lancamentos`.

Os handlers e dialogs (edit/delete) já existem parcialmente — completar e conectar.

## Parte 3 — Dashboard fintech moderna

Substituir o layout atual da aba **Dashboard** por um visual fintech premium, **mantendo os dados e cálculos atuais** (`computeFinKpis` e `groupByMonth`).

### Estrutura visual nova

```text
┌──────────────────────────────────────────────────────────────┐
│ HERO: Saldo do período (grande)  + delta vs período anterior │
│       sparkline mini à direita                               │
└──────────────────────────────────────────────────────────────┘
┌─────────────┬─────────────┬─────────────┬─────────────┐
│ Receita     │ Despesa     │ A receber   │ Atrasados   │
│ recebida    │ paga        │ pendente    │ (alerta)    │
│ + sparkline │ + sparkline │ + barra %   │ + contador  │
└─────────────┴─────────────┴─────────────┴─────────────┘
┌──────────────────────────────┬───────────────────────────┐
│ Gráfico Receitas × Despesas  │ Donut: composição do mês  │
│ (Area chart suave, gradient) │ (receita vs despesa vs    │
│ — período completo           │  saldo pendente)          │
└──────────────────────────────┴───────────────────────────┘
┌──────────────────────────────────────────────────────────┐
│ Próximos vencimentos (timeline lateral, top 5)           │
│ + Top categorias do período (barra horizontal monotone)  │
└──────────────────────────────────────────────────────────┘
│ Tabela de lançamentos (mantida, com nova coluna Ações)   │
│ Bloco de auditoria/cobertura (compactado, collapsible)   │
```

### Estilo
- Cards `rounded-2xl border bg-card/60 backdrop-blur` com sombras `shadow-sm`, hover `shadow-md`.
- Tipografia: KPIs em `font-mono tabular-nums`, labels em `text-[11px] uppercase tracking-wider text-muted-foreground`.
- Cores tokens do design system: `--success`, `--destructive`, `--primary`. **Sem hardcode.**
- Sparklines com `recharts <AreaChart>` sem eixos, gradient `from-primary/40 to-transparent`.
- Donut com `recharts <PieChart>` monotone (tons de primary + muted).
- Ícones `lucide-react` em circle background `bg-primary/10 text-primary p-2 rounded-xl`.
- Animação suave de entrada nos cards (`animate-in fade-in slide-in-from-bottom-2 duration-500`).

### Componentes novos (todos em `src/components/financeiro/painel/`)
- `DashboardHero.tsx` — saldo grande + delta + sparkline
- `KpiCardModern.tsx` — KPI com sparkline embutida
- `ReceitaDespesaChart.tsx` — area chart com gradient
- `ComposicaoDonut.tsx` — donut composição
- `ProximosVencimentos.tsx` — timeline lateral
- `TopCategorias.tsx` — barras horizontais

Cada componente recebe `lancs` ou KPIs já calculados — **zero mudança de cálculo**.

### Bloco de auditoria
- Colapsado por padrão dentro de `<Collapsible>` com título "Diagnóstico de cobertura de nomes".

## Resultado esperado
- ✅ Boleto abre automaticamente; botão "Imprimir agora" no resultado.
- ✅ Nenhum lançamento duplicado após gerar cobrança (validado pelo contador no diagnóstico).
- ✅ Tabela com botões Visualizar boleto / Editar / Excluir em cada linha.
- ✅ Valor salvo = valor digitado = valor no Asaas (validado no diagnóstico).
- ✅ Dashboard com visual fintech moderno: hero de saldo, KPIs com sparkline, area chart, donut, timeline de vencimentos, top categorias.
- ✅ Nenhuma outra tela do sistema é alterada.
