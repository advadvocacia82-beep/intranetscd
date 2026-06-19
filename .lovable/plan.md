## Escopo

Tarefa grande envolvendo 3 fases sequenciais (A→B→C) e publish. Aprovação para começar — depois executo de ponta a ponta num único turno.

---

## FASE A — Visão por Cliente + menu enxuto

**Novos arquivos**
- `src/pages/financeiro/VisaoPorClientePage.tsx` — layout 2 painéis (lista 320px à esquerda + detalhe à direita), busca incremental, 4 KPIs globais do mês, filtros (Todos/Em dia/A vencer/Inadimplentes/Quitados), ordenação por nome/devido/data.
- Painel direito: header do cliente (nome, CPF/CNPJ, telefone, processos vinculados), 4 KPIs do cliente, tabs internas **Tudo / Cobranças Asaas / Lançamentos manuais / RPV-Precatório / Histórico**, botões "+ Novo lançamento" (reusa `NovoLancamentoDialog`) e "Gerar PDF do cliente".
- Empty state: 5 clientes mais movimentados do mês como atalho.

**Fonte de dados unificada**: `fin_lancamentos` + `asaas_charges` + `rpvs` + `precatorios`, unidos por nome/CPF normalizado, ordenados cronologicamente. Reaproveita `useFinanceiroLocal`, `useRpvs`, `usePrecatorios`.

**Roteamento**
- `/financeiro` → VisaoPorClientePage (default)
- `/financeiro/painel` → painel atual
- `/financeiro/relatorios` → RelatoriosFinanceiros
- `/financeiro/centros-custo` → Configurações
- Rotas antigas (`/lancamentos`, `/asaas`, `/cobrancas`, `/rpv`, `/precatorios`, `/lancamentos-legado`) mantidas funcionando; `/financeiro/legado` redireciona para `/financeiro`.

**Sidebar** (`AppSidebar.tsx`): submenu Financeiro reduzido a 4 itens (Visão por Cliente, Painel, Relatórios, Configurações).

**Manual no header global** (`TopBar.tsx`): ícone `BookOpen` ao lado de tema/notificações apontando para `/financeiro/manual`.

---

## FASE B — 3 bugs

Investigação + fix com causa raiz reportada no chat:

- **B.1 Relatório incompleto** — auditar `RelatoriosFinanceiros.tsx` e edge functions de relatório; provável INNER JOIN com `advbox_clients`/`fin_lancamentos.cliente_id` cortando linhas sem vínculo. Fix: trocar por LEFT JOIN e fallback "Cliente não identificado" usando `cliente_nome`.
- **B.2 PDFs iguais** — auditar edge functions de PDF (`asaas-bank-slip-pdf`, `asaas-installment-booklet`) e cache no Storage. Suspeita: nome de arquivo determinístico no bucket `asaas-booklets` com TTL de 24h servindo PDF cacheado de outro registro quando o ID muda mas o filename colide, ou frontend reusando `installmentId` entre linhas. Fix: garantir path por payment_id real + invalidar cache em divergência.
- **B.3 Edição quebrada** — abrir `EditarLancamentoDialog.tsx` + RLS de `fin_lancamentos`. Provavelmente policy UPDATE não permite quem criou. Fix: policy UPDATE `created_by = auth.uid() OR has_role(auth.uid(),'admin')`, ou ajuste no submit handler conforme erro real.

Cada fix vem com diagnóstico real (não chute) após leitura dos arquivos.

---

## FASE C — Manual por tarefa

Reescrever `ManualFinanceiroPage.tsx`:
- Hero + busca incremental
- 5 categorias clicáveis (Receber/Pagar/Consultar/Cobrar/Relatórios)
- 12 tarefas em accordion, passo-a-passo numerado, linguagem da Suzane, citando a tela exata
- Rodapé: card "4 palavras essenciais" + contato Rafael Egg Nunes

---

## Fechamento

1. `security--run_security_scan` — corrijo críticos novos sem perguntar.
2. `preview_ui--publish` silencioso.
3. Reporto: resumo Visão por Cliente, causa+fix dos 3 bugs, nº tarefas Manual, URL publicada.

**Posso seguir?**