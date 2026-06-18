## Plano — Ajustes no Painel ADVBOX

Escopo restrito ao módulo novo (`/financeiro/painel-advbox`). Financeiro antigo intocado.

### 1. Helper central de consolidação
Criar `src/components/financeiro/painel/consolidarLancamentos.ts`:
- Recebe `fin_lancamentos` (locais + advbox) e `asaas_charges`
- Normaliza schema único: `{id, origem, tipo, cliente_nome, descricao, categoria, centro_custo, conta, valor, data_vencimento, data_pagamento, competencia, status, advbox_transaction_id, asaas_charge_id, boleto_url, pix_qrcode, created_at}`
- Dedupe por: `advbox_transaction_id` → `asaas_charge_id` → `externalReference` → id local
- Marca origem combinada: `Local + ADVBOX`, `Local + Asaas`, `ADVBOX + Asaas`
- Status calculado por helper (recebido/pago/vencido/boleto_gerado/pendente)
- Helpers de totais: `calcSaldo`, `calcReceitaMes`, `calcDespesaMes`, `groupByMes`

### 2. Edge function — corrigir paginação de clientes
`advbox-sync-cadastros`:
- Aumentar loop de páginas (300+), continuar enquanto vier `data.length > 0`
- Logar progresso por página (`console.log`)
- Retornar `{people: total, pages: n}`
- Aplicar mesma lógica robusta às demais entidades (categorias/contas/centros já vêm de `/settings`)

`advbox-sync-transactions`:
- Já paginado; ampliar limite e adicionar mapeamento de `competence` formato `MM/YYYY` → `YYYY-MM-01`
- Mapear corretamente `dueDate`, `paymentDate`, `payment_date`, `accrualDate`, `referenceMonth`

### 3. Dashboard (`PainelAdvbox` aba Dashboard)
- Buscar `fin_lancamentos` + `asaas_charges` via hooks
- Passar pelo `consolidarLancamentos`
- Filtros padrão: período = mês atual, base = vencimento
- Filtros: período (Mês atual/anterior/30d/Ano/Todos/Personalizado), tipo (Todos/Rec/Desp), origem, status, cliente, categoria, conta, centro de custo, base de data
- Cards: Saldo, Receita prevista, Despesa prevista, com cálculo correto sem duplicidade
- Gráfico Receita x Despesa agrupado por mês de vencimento (default), respeitando base de data

### 4. Aba Transações — redesign
Reescrever `TransacoesTab.tsx`:
- Cabeçalho com título + subtítulo + botões Sincronizar ADVBOX / Sincronizar cadastros
- Botões rápidos: Todos / Receitas / Despesas
- Filtros: período, base de data, origem, status, cliente, categoria, conta, centro de custo
- Tabela: Vencimento, Pagamento, Competência (MM/AAAA), Tipo, Pessoa, Descrição, Categoria, Centro custo, Conta, Origem, Valor (sinal), Status (badge), Boleto/Pix (ícone), Ações
- Receitas verde, despesas negativo, vencidos destaque vermelho — somente tokens semânticos (sem hex/text-white)
- Linhas vêm do helper consolidado (sem duplicação)

### 5. Modal Novo Lançamento
`ComboboxCache` já usa busca local com trigram; ajustar:
- Sem limite 200 (já paginamos no sync)
- Fallback opcional: se 0 resultados locais, chamar edge `advbox-search-people` (criar leve) — ou apenas confiar no cache pós-sync. **Decisão: confiar no cache pós-sync; expor botão "Sincronizar" no combobox vazio.**

### 6. Status helper
Reutilizar `statusLancamento.ts` ampliando para considerar `asaas_charge_id` + `boleto_url`.

### Arquivos a criar/editar
- **criar**: `src/components/financeiro/painel/consolidarLancamentos.ts`
- **criar**: `src/hooks/usePainelAdvboxData.ts` (busca fin_lancamentos + asaas_charges + aplica consolidador)
- **editar**: `src/pages/financeiro/PainelAdvbox.tsx` (Dashboard com cards/gráfico/filtros corretos)
- **editar**: `src/components/financeiro/painel/TransacoesTab.tsx` (redesign completo + filtros + botões)
- **editar**: `src/components/financeiro/painel/statusLancamento.ts` (status mais completo)
- **editar**: `supabase/functions/advbox-sync-cadastros/index.ts` (paginação ampliada)
- **editar**: `supabase/functions/advbox-sync-transactions/index.ts` (mapeamento competência/data)
- **editar**: `src/components/financeiro/painel/SincronizacaoTab.tsx` (já bom, só ajustar mensagem de progresso)

### Garantias
- Nenhum arquivo do financeiro antigo (`/financeiro` exceto subpasta `painel/`, `CobrancasAsaas`, RPV, Precatório, relatórios) será alterado
- Sem novas migrações (estrutura atual já suporta)
- Tokens semânticos do design system (sem cores hex hard-coded)

Posso prosseguir?