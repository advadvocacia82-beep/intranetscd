# Reescrita completa do menu Publicações DJE — modelo Egg Nunes

Baseado no [projeto referência](/projects/6458ef5d-35e7-45c8-8fec-404e1aeaa6af). A abordagem deles é tecnicamente superior: ao invés de mandar `match_all` ou `range` no DataJud (que retorna processos aleatórios), eles **listam os processos do escritório** (via `advbox_tarefas_cache`) e perguntam ao DataJud `terms.numeroProcesso=[lote_de_20]` por endpoint correto. Isso retorna apenas processos do escritório com movimentações REAIS, e funciona em qualquer tribunal sem precisar saber qual usar.

## O que muda na arquitetura

### 1. Edge Function `pje-publicacoes` — reescrita completa

Substituir a versão atual (que faz `range` cego no DataJud) por uma orientada a processos do escritório:

- **Roteamento por número CNJ**: função `getEndpointForProcess(num)` usa o segmento do número CNJ (`J.TR`) para descobrir o tribunal correto (TJ-XX, TRF-N, TRT-NN). Suporta os 27 TJs, 6 TRFs, 24 TRTs.
- **Fonte de processos**: lê `advbox_tarefas_cache.process_number` distintos (já temos 6 hoje, vai crescer com a sincronização ADVBox).
- **Mapa de clientes**: usa `advbox_tarefas_cache.customers_display` para preencher o `destinatario` (cliente) automaticamente.
- **Ações suportadas** (todas com CORS e sem `region`):
  - `search-local` — paginado, junta `publicacoes_dje_reads` para marcar lidas.
  - `search-api` — varre DataJud por lotes de 20 processos por endpoint, extrai movimentações relevantes (regex `/intima|cita|notifica|publica|expedi|despacho|decisão|sentença|julgamento|acórdão|audiência|petiç/i`), classifica em CI/IN/NT, deduplica por `hash`, salva.
  - `search-comunicapje` — varre `https://comunicaapi.pje.jus.br/api/v1/comunicacao` por advogado monitorado (Sueli Pereira Dias), pagina até esgotar.
  - `enrich-existing` — preenche `destinatario` retroativamente a partir do `customers_display`, e extrai partes (REQUERENTE/AUTOR/RECLAMANTE) do HTML quando ADVBox não conhece o processo.
  - `mark-read` / `mark-unread` — usa `publicacoes_dje_reads`.
  - `check-credentials` — testa conectividade com DataJud (`api_publica_tjmg` com `size:1`).
- **Conteúdo legível**: o conteúdo da movimentação vira `nome | complementos formatados (descricao: nome) | classe processual` em vez de códigos numéricos.

### 2. Edge Function `sync-pje-publicacoes` — cron

Substituir a versão atual por uma que:
- Roda **2x ao dia** (08:00 e 18:00 BRT) via `pg_cron`.
- Janela móvel: últimas 24h para DataJud, últimos 7 dias para ComunicaPJe (cobre fim de semana).
- Lê `dje_advogados_monitorados` para pegar os nomes (Sueli Pereira Dias).
- Roda DataJud (todos os processos do escritório) → ComunicaPJe (por advogado) → enriquecimento de clientes.
- Exige `Authorization: Bearer SUPABASE_SERVICE_ROLE_KEY`.

### 3. Página `PublicacoesDJE.tsx` — UI legível

Reescrever para o formato do projeto referência, mais limpo e organizado:

```text
┌──────────────────────────────────────────────────────────────────┐
│ 📑 Publicações DJE                                                │
│ Monitoramento automatizado · DataJud (CNJ) + Comunica PJe        │
├──────────────────────────────────────────────────────────────────┤
│ ┌─ Filtros de busca ─────────────────────────────────────────┐   │
│ │ OAB  UF  Advogado  Nº Processo  Tribunal  De  Até  Tipo    │   │
│ │ [🔍 Buscar DataJud] [🔍 Comunica PJe] [↻ Cache] [👥 Adv]    │   │
│ └────────────────────────────────────────────────────────────┘   │
│ ┌─ Verificação por tribunal (após DataJud) ──────────────────┐   │
│ │ TJMA ✓ 12 novas · TRF1 ✓ 3 · TRT16 ⚠ 1 (timeout)            │   │
│ └────────────────────────────────────────────────────────────┘   │
│ ┌─ Filtros de resultado ─────────────────────────────────────┐   │
│ │ Texto  Lidas  Período (Hoje/7d/30d/Mês)  Advogado  Ordem   │   │
│ └────────────────────────────────────────────────────────────┘   │
│ ┌─ Tabs ─────────────────────────────────────────────────────┐   │
│ │ [Comunica PJe (124)] [DataJud (89)]                         │   │
│ ├────────────────────────────────────────────────────────────┤   │
│ │ Card por publicação:                                       │   │
│ │  ┌─────────────────────────────────────────────────────┐   │   │
│ │  │ 🔴 não lida   [Intimação]   24/03/2026               │   │   │
│ │  │ 0801546-78.2025.8.10.0082 · TJMA · 1ª Vara Cível    │   │   │
│ │  │ Cliente: IVALDO FERREIRA VINHAS                      │   │   │
│ │  │ Advogada: Sueli Pereira Dias                         │   │   │
│ │  │ Réplica/Impugnação à Contestação | Prazo: 15 dias   │   │   │
│ │  │ [👁 Detalhes]  [✓ Marcar como lida]                  │   │   │
│ │  └─────────────────────────────────────────────────────┘   │   │
│ └────────────────────────────────────────────────────────────┘   │
│ [Carregar mais (89/247)]                          [⬇ CSV]        │
└──────────────────────────────────────────────────────────────────┘
```

Detalhes da UI:
- **Cards** ao invés de tabela densa — muito mais legível em mobile/tablet.
- **HTML do ComunicaPJe** decodificado: `<br>`, `&Aacute;`, `&nbsp;` etc. são convertidos para texto limpo.
- **Conteúdo DataJud** reconstruído a partir do `raw_data.movimento` (sem códigos numéricos).
- **Diálogo de detalhes** com conteúdo completo, partes envolvidas, link para o processo.
- **Cache local** persistido em `localStorage` para abertura instantânea (revalida em background).
- **Skeleton** durante o primeiro carregamento.
- **Badges coloridas** por tipo: Citação (vermelho), Intimação (azul), Notificação (cinza).
- **Indicador "atualizando em segundo plano"** no canto superior.

### 4. Cron — agendamento via `pg_cron`

Em vez de criar via migração, gerar SQL para insert que o usuário aprova:
```sql
SELECT cron.schedule(
  'sync-publicacoes-dje-manha', '0 11 * * *',  -- 08:00 BRT
  $$ SELECT net.http_post(
    url:='https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/sync-pje-publicacoes',
    headers:='{"Authorization":"Bearer <SERVICE_ROLE>","Content-Type":"application/json"}'::jsonb
  ) $$);
SELECT cron.schedule(
  'sync-publicacoes-dje-tarde', '0 21 * * *',  -- 18:00 BRT
  $$ ... $$);
```

Habilitar `pg_cron` e `pg_net` se não estiverem ativos.

## Arquivos afetados

- **Reescrever**: `supabase/functions/pje-publicacoes/index.ts` (~600 linhas)
- **Reescrever**: `supabase/functions/sync-pje-publicacoes/index.ts` (~400 linhas)
- **Reescrever**: `src/pages/PublicacoesDJE.tsx` (UI cards + tabs + skeleton)
- **Migration**: habilitar `pg_cron`/`pg_net` + agendar 2 jobs
- **Manter**: `src/components/dje/AdvogadosMonitoradosDialog.tsx` e tabela `dje_advogados_monitorados` (já existem).

## Particularidades do nosso projeto

- Fonte de processos: `advbox_tarefas_cache.process_number` + `customers_display` (já é string formatada, mais simples que o `raw_data.lawsuit.customers` deles).
- Advogado padrão: Sueli Pereira Dias (lido de `dje_advogados_monitorados`, não hardcoded como o Rafael Egg Nunes deles).
- DATAJUD_API_KEY já configurada como secret.

## Resultado esperado

- Hoje: DataJud retorna 0 publicações porque a query é cega.
- Pós-implementação: para cada um dos 6 processos do escritório (e crescente conforme ADVBox sincroniza mais), o sistema vai buscar **as movimentações reais** no tribunal correto, classificar e exibir como cards legíveis.
- Cron diário 2x ao dia mantém a base atualizada sem intervenção manual.
- Cliente preenchido automaticamente em ~100% das publicações cujos processos estão no ADVBox.
