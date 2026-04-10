

## Plano: Adicionar Submenus RPV e Precatório no Financeiro

### Resumo

Criar duas tabelas no banco (rpvs e precatorios) com histórico de observações, duas páginas completas com CRUD, filtros, cards KPI e busca, e registrar as rotas no sidebar e no router.

### 1. Migração SQL

Criar tabelas:

**`rpvs`**: id, numero_processo, nome_cliente, tipo_acao, situacao (enum: nao_expedida, expedida, aguardando_pagamento, pago, com_pendencia), fase (enum: em_calculo, em_expedicao, protocolada, em_tramite, liberada, finalizada), data_expedicao, data_prevista_pagamento, valor, responsavel_interno, created_by (uuid ref auth.users), created_at, updated_at. RLS por authenticated.

**`precatorios`**: id, numero_processo, nome_cliente, tipo_acao, situacao (enum: nao_expedido, expedido, inscrito, aguardando_orcamento, pago, com_pendencia), fase (enum: em_calculo, em_expedicao, protocolado, inscrito_orcamento, em_fila, liberado, finalizado), ano_inscricao, previsao_pagamento, valor, numero_precatorio, ente_devedor, responsavel_interno, created_by, created_at, updated_at. RLS por authenticated.

**`rpv_observacoes`** e **`precatorio_observacoes`**: id, rpv_id/precatorio_id, texto, created_by, created_at. Para histórico de observações com data e usuário.

### 2. Hooks

- `src/hooks/useRpvs.ts` — CRUD queries/mutations para rpvs + observações
- `src/hooks/usePrecatorios.ts` — CRUD queries/mutations para precatorios + observações

### 3. Páginas

- `src/pages/financeiro/Rpv.tsx` — Página completa com:
  - 4 cards KPI (Total, Aguardando Pagamento, Pagas, Com Pendência)
  - Busca por cliente/processo
  - Filtros: situação, fase, tipo de ação
  - Tabela paginada com ações (ver, editar, histórico, excluir)
  - Dialog de cadastro/edição
  - Drawer de histórico de observações
  - Destaque visual por status (amarelo/vermelho/verde/cinza)

- `src/pages/financeiro/Precatorio.tsx` — Mesma estrutura, campos específicos (ano inscrição, ente devedor, nº precatório, previsão pagamento)

### 4. Rotas e Menu

- **AppSidebar.tsx**: Adicionar `{ label: "RPV", path: "/financeiro/rpv" }` e `{ label: "Precatório", path: "/financeiro/precatorio" }` nos children do Financeiro
- **App.tsx**: Importar e registrar as duas rotas

### 5. Arquivos Afetados

| Arquivo | Ação |
|---|---|
| Migração SQL | Criar 4 tabelas + RLS |
| `src/hooks/useRpvs.ts` | Novo |
| `src/hooks/usePrecatorios.ts` | Novo |
| `src/pages/financeiro/Rpv.tsx` | Novo |
| `src/pages/financeiro/Precatorio.tsx` | Novo |
| `src/components/layout/AppSidebar.tsx` | Adicionar 2 itens no menu |
| `src/App.tsx` | Adicionar 2 rotas |

