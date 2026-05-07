## Objetivo
Adicionar um filtro de período na aba **Cobranças** (`/financeiro/asaas`) para limitar a lista por **data de vencimento (`due_date`)**, com três opções:
- **7 dias** (próximos/últimos 7 dias a partir de hoje)
- **Mês atual** (do dia 1 ao último dia do mês corrente) — **padrão ao abrir a tela**
- **Personalizado** (usuário escolhe data inicial e final)

KPIs (Recebido, Pendente, Em atraso, Total) e o gráfico de pizza passam a refletir o período selecionado.

## Onde mexer
Apenas em `src/pages/financeiro/CobrancasAsaas.tsx` (UI + filtro). Sem mudanças no banco, edge functions ou cron — a sincronização contínua (1 min) já carrega tudo.

## Implementação

1. **Estado novo**:
   - `periodPreset: "7d" | "month" | "custom"` — default `"month"`.
   - `dateFrom`, `dateTo` (YYYY-MM-DD) calculados a partir do preset; editáveis quando `custom`.

2. **UI** (logo abaixo das abas Todas/Pendentes/Recebidas/Atrasadas, mantendo visual fintech rounded-2xl):
   - `Select` com as três opções.
   - Quando `custom`: dois `Input type="date"` (De / Até).
   - Persistir escolha em `localStorage` (`asaas:cobrancas:period:v1`).

3. **Filtro**:
   - Aplicar `c.due_date >= dateFrom && c.due_date <= dateTo` ao array `charges` antes de renderizar e antes do cálculo de `stats` (via `useMemo` derivado `filteredCharges`).
   - Manter os filtros existentes (status, busca por nome) combinados.

4. **KPIs / gráfico**: passam a usar `filteredCharges`.

5. **Contador "Total cobranças"**: passa a refletir o período (ex.: "200" → quantidade do mês atual).

## Observações
- Não altera layout, cores, menu, sidebar nem responsividade — só adiciona o controle de período.
- Continua puxando todas as cobranças do banco (sem limite); o recorte é apenas visual no cliente, garantindo navegação rápida entre períodos sem novo round-trip.
