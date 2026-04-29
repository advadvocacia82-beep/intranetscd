## Menu Publicações DJE — Implementação Completa

A página `PublicacoesDJE`, as edge functions `pje-publicacoes` / `sync-pje-publicacoes`, as tabelas `publicacoes_dje` / `publicacoes_dje_reads` e o item de menu **NÃO existem ainda** no projeto. Vou criar tudo do zero, configurando os defaults para a Dra. **Sueli Pereira Dias (OAB/MA 6.834)** e tribunais prioritários **TJMA, TRF1, TRT16**.

---

### 1. Banco de dados (migration)

**Tabela `publicacoes_dje`**
- `id` uuid PK
- `numero_processo` text, `tribunal` text, `siglatribunal` text
- `tipo_comunicacao` text CHECK in ('CI','IN','NT')
- `data_disponibilizacao` date, `data_publicacao` date
- `conteudo` text, `destinatario` text
- `meio` text CHECK in ('DataJud','ComunicaPJe')
- `nome_advogado` text, `numero_comunicacao` text
- `hash` text UNIQUE (deduplicação)
- `raw_data` jsonb, `created_at`, `updated_at`
- Índices em `numero_processo`, `tribunal`, `meio`, `data_disponibilizacao`, `nome_advogado`

**Tabela `publicacoes_dje_reads`**
- `id` uuid PK
- `publicacao_id` uuid FK → publicacoes_dje(id) on delete cascade
- `user_id` uuid FK → auth.users(id) on delete cascade
- `read_at` timestamptz default now()
- UNIQUE (publicacao_id, user_id)

**RLS** habilitada — usuários autenticados leem todas as publicações; cada usuário gerencia apenas seus próprios reads.

---

### 2. Edge function `pje-publicacoes`

Arquivo: `supabase/functions/pje-publicacoes/index.ts`

Roteamento por `action`:
- **`search-local`** — query no banco com filtros (tribunal, tipo, datas, nome_advogado, texto) + paginação 500/página + join com `publicacoes_dje_reads` para campo `isRead`.
- **`search-api`** (DataJud) — POST para `https://api-publica.datajud.cnj.jus.br/api_publica_{tribunal}/_search` com header `Authorization: APIKey ${DATAJUD_API_KEY}`. Filtra movimentações por regex (intimação, citação, notificação, despacho, sentença, julgamento). Gera `hash = sha256(numero_processo + codigoMovimentacao + dataHora)`. Upsert no banco. Captura erros por tribunal sem abortar.
- **`search-comunicapje`** — GET paginado em `https://comunicaapi.pje.jus.br/api/v1/comunicacao?nomeAdvogado=...&dataDisponibilizacaoInicio=...&itensPorPagina=100&pagina=N`. Loop até `meta.totalPaginas`. Hash sobre `numero_comunicacao`. Upsert.
- **`enrich-existing`** — varre publicações sem `destinatario`/`tribunal` e tenta cruzar com AdvBox (via `advbox-proxy` ou tabela local de clientes) para preencher.
- **`mark-read`** / **`mark-unread`** — insert/delete em `publicacoes_dje_reads` para o `auth.uid()` do JWT.

Resposta padronizada: `{ data, totalCount, novas, cached, errors, processosTotal }`.

CORS via `corsHeaders` do SDK. Validação JWT em código (lê `Authorization` header e usa `supabase.auth.getUser`).

---

### 3. Edge function `sync-pje-publicacoes`

Arquivo: `supabase/functions/sync-pje-publicacoes/index.ts`

- Sem JWT (chamada por cron).
- Executa `search-comunicapje` para os advogados configurados (Sueli Pereira Dias, Rafael Egg Nunes, Guilherme Zardo Rocha) nos últimos 7 dias.
- Executa `search-api` DataJud nos tribunais prioritários (TJMA, TRF1, TRT16) para processos cadastrados na tabela `processes`/AdvBox cache.
- Loga resultado em `sync_logs` (se existir) ou retorna JSON.

Cron sugerido (a configurar depois via SQL): a cada 2 horas em dias úteis.

---

### 4. Página `src/pages/PublicacoesDJE.tsx`

**Layout** (usa `ModulePage` + componentes shadcn):

```text
┌──────────────────────────────────────────────────┐
│ Publicações DJE                          [Export]│
├──────────────────────────────────────────────────┤
│ Painel de Busca                                  │
│  OAB nº [6834]  UF [MA]  Adv [Sueli P. Dias]    │
│  Processo [____]  Tribunal [TJMA▼]              │
│  De [__/__/__]  Até [__/__/__]  Tipo [Todos▼]   │
│  [Buscar DataJud] [Buscar PJe] [Cache Local]    │
├──────────────────────────────────────────────────┤
│ Filtros: [busca texto] [Status▼] [Período▼]     │
│          [Advogado▼] [Ordenar▼] [Enriquecer]    │
├──────────────────────────────────────────────────┤
│ ┌Tabs──────────────────────────────────────────┐ │
│ │ [Comunica PJe (12)] [DataJud (34)]           │ │
│ ├──────────────────────────────────────────────┤ │
│ │ ● [IN] [PJe] 1234567-89.2024.8.10.0001 TJMA │ │
│ │   Sueli Pereira Dias · Cliente: João Silva  │ │
│ │   12/04/2026 — Intime-se a parte autora...  │ │
│ │            [Marcar lido] [Ver detalhes]      │ │
│ └──────────────────────────────────────────────┘ │
│ [Carregar mais (500)]                            │
└──────────────────────────────────────────────────┘
```

**Estado e lógica:**
- Defaults: `oab=6834`, `uf=MA`, `advogado="Sueli Pereira Dias"`, tribunal default `TJMA`.
- Cache `localStorage` chave `publicacoes_dje_cache` — exibe imediato e revalida em background.
- Três botões disparam `supabase.functions.invoke('pje-publicacoes', {body:{action,filters},region:SaEast1})`.
- Toast com resumo: `${processosTotal} processos consultados, ${data.length} encontradas, ${novas} novas`.
- Erros parciais (`errors[]`) → `toast.warning`.
- Tabs filtram por `meio`. Badge com contagem dinâmica.
- Filtros client-side via `useMemo` (texto, status leitura, período, advogado, ordenação).
- Badges coloridos: CI=azul, IN=amarelo, NT=cinza; fonte: PJe (verde) / DataJud (roxo).
- Indicador de leitura: bolinha azul não-lido / cinza lido.
- Número CNJ formatado pela função existente em `src/lib/cnj-parser.ts`.
- Dialog de detalhes: todos os campos + conteúdo integral + JSON colapsável (`<details>`) do `raw_data` + botão marcar lido/não-lido.
- Export CSV usa `exportToCSV` de `src/lib/export-utils.ts`.
- Paginação "Carregar mais" incrementa `page` em `search-local`.

---

### 5. Integração com app

- **`src/App.tsx`**: import lazy de `PublicacoesDJE` + rota `<Route path="/publicacoes-dje" element={<ProtectedRoute><PublicacoesDJE /></ProtectedRoute>} />`.
- **`src/components/layout/AppSidebar.tsx`**: adicionar item `{ label: "Publicações DJE", path: "/publicacoes-dje" }` dentro da seção **Jurídico** (logo após "Andamentos") com `moduleKey: "juridico"` herdado.
- **`system_modules`** (tabela existente): inserir entrada `publicacoes_dje` para respeitar a regra de toggle por admin. (Insert via tool.)

---

### 6. Detalhes técnicos

- **Secrets já disponíveis**: `DATAJUD_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADVBOX_API_TOKEN`. Nada novo a adicionar.
- **Sem CHECK com `now()`** — apenas CHECK por enum estático (CI/IN/NT, DataJud/ComunicaPJe).
- **`hash` UNIQUE + `ON CONFLICT (hash) DO NOTHING`** na inserção (deduplicação).
- **Comunica PJe** sem auth — fetch direto do edge.
- **Tribunais suportados** (lista no select): TJMA, TJSP, TJMG, TJRJ, TJRS, TJBA, TJPR, TJSC + TRF1–TRF6 + TRT1–TRT24 + STJ, STF, TST.
- **Erros do DataJud por tribunal** capturados em `errors[]`, retornados sem 500.
- **Performance**: `useMemo` em todos os filtros derivados; `React.lazy` para a página.
- **Sem novos componentes globais** — reutiliza `Button`, `Card`, `Badge`, `Tabs`, `Dialog`, `Select`, `Input`, `toast` (sonner) e `ModulePage`.

---

### Arquivos criados/alterados

**Criar:**
- `supabase/migrations/<ts>_publicacoes_dje.sql`
- `supabase/functions/pje-publicacoes/index.ts`
- `supabase/functions/sync-pje-publicacoes/index.ts`
- `src/pages/PublicacoesDJE.tsx`

**Editar:**
- `src/App.tsx` (rota)
- `src/components/layout/AppSidebar.tsx` (item de menu)

**Insert (dados):**
- linha em `system_modules` para `publicacoes_dje`.
