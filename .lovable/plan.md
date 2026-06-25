## Escopo

Criar grupo **Comercial** na sidebar com 3 features 100% novas, sem duplicar WhatsApp/CRM/Agenda. Reaproveita `crm_leads`, `crm_oportunidades`, `crm_clientes`, `whatsapp_conversations`, `agenda_eventos`.

## Rotas novas

- `/comercial/pipeline` — Kanban visual drag-and-drop
- `/comercial/dashboard` — KPIs cruzados
- `/comercial/automacoes` — regras + execução

## 1. Kanban Pipeline (`/comercial/pipeline`)

- Board com 5 colunas fixas (estágios padrão CRM): Novo, Qualificado, Proposta, Negociação, Ganho/Perdido.
- Cada card = `crm_oportunidades` (fallback `crm_leads` se vazio). Mostra: nome cliente, valor, dias parado, badge de origem (WhatsApp / Manual), avatar do responsável.
- Drag-and-drop entre colunas (`@dnd-kit/core` já instalado) → atualiza `crm_oportunidades.estagio`.
- Filtros topo: responsável, período, valor mínimo, origem.
- Botão "+ Nova oportunidade" abre dialog reutilizando form existente.
- Click no card abre drawer lateral com histórico de interações (`crm_interacoes`) + atalho pra conversa WhatsApp vinculada.

## 2. Dashboard Comercial (`/comercial/dashboard`)

KPIs em cards (cruzamento tabelas existentes):
- Leads novos no mês (`crm_leads` created_at)
- Taxa de conversão (Ganhos / Total fechados)
- Ticket médio (avg `valor` em Ganhos)
- Tempo médio de fechamento (dias)
- Previsão de fechamento mês (sum valor estágio Proposta+Negociação × prob)
- Ranking responsável (top 5)

Gráficos (Recharts):
- Funil (Novo→Ganho, contagem)
- Receita prevista vs realizada por mês (12m)
- Origem dos leads (pizza: WhatsApp, Site, Indicação, Outro)

## 3. Automações Comerciais (`/comercial/automacoes`)

Tabela nova `comercial_automacoes`:
- `nome`, `ativo`, `gatilho` (enum: lead_parado, oportunidade_ganha, estagio_mudou, sem_resposta_dias), `condicoes` (jsonb), `acoes` (jsonb: enviar_whatsapp_template, criar_tarefa, criar_evento_agenda, mover_estagio, notificar_user), `created_by`, timestamps.
- Tabela `comercial_automacoes_logs` (execucoes).

UI: lista de regras + dialog "Nova Automação" com builder simples (select gatilho → form de condições → seletor de ações). Toggle ativo/inativo.

Edge function nova `comercial-automacoes-run` (cron a cada 1h via pg_cron):
- Varre regras ativas, avalia condições contra `crm_leads`/`crm_oportunidades`, executa ações usando funções já existentes (`whatsapp-send-message`, insert em `tarefas_processuais`, etc).
- Loga em `comercial_automacoes_logs`.

## Sidebar

Adicionar item `Comercial` (ícone Briefcase) em `AppSidebar.tsx` com 3 subitens. Toggle no `system_modules` pra admin esconder.

## Arquivos

**Novos:**
- `src/pages/comercial/PipelinePage.tsx`
- `src/pages/comercial/DashboardPage.tsx`
- `src/pages/comercial/AutomacoesPage.tsx`
- `src/components/comercial/KanbanColumn.tsx`
- `src/components/comercial/OportunidadeCard.tsx`
- `src/components/comercial/AutomacaoDialog.tsx`
- `src/hooks/useComercialAutomacoes.ts`
- `supabase/functions/comercial-automacoes-run/index.ts`

**Editados:**
- `src/App.tsx` — 3 rotas novas
- `src/components/layout/AppSidebar.tsx` — grupo Comercial
- `src/pages/Manual.tsx` — seção Comercial

**Migration:**
- `comercial_automacoes` + `comercial_automacoes_logs` + RLS + GRANTs
- pg_cron schedule

## Fora de escopo (Fase 2 se quiser depois)

- Editor visual de fluxo de bot (canvas drag) — pesado, fica pra próxima
- Templates de proposta PDF
- Forecast com IA
