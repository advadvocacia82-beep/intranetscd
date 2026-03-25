

## Plano: Andamentos Processuais com DataJud + Cobertura Nacional

### Contexto Atual

- **Andamentos** (`Andamentos.tsx`): puxa apenas do ADVBox via `useAdvboxLastMovements`
- **Processos** (`Processos.tsx`): tabela local `processos` com `numero_processo`, `tribunal`, `vara`, `comarca`
- **Tribunais** (`Tribunais.tsx`): tabela `tribunal_processos` separada, consulta simulada (fake delay + texto fixo)
- Não existe integração real com nenhum tribunal

### Abordagem Técnica

A API pública **DataJud do CNJ** (`https://api-publica.datajud.cnj.jus.br`) é gratuita e cobre **todos os tribunais do Brasil** (TJs, TRFs, TRTs, STF, STJ, TST). Ela usa Elasticsearch e aceita busca por número de processo no padrão CNJ. Não requer certificado digital — apenas uma API key gratuita.

Para PJe e APIs específicas de tribunais: não há APIs públicas unificadas que aceitem consulta programática sem certificado digital. O DataJud já indexa as movimentações do PJe, então a cobertura é completa via uma única API.

---

### Parte 1 — Tabela de Histórico de Andamentos

**Migration:** Criar tabela `processo_andamentos` para armazenar movimentações consultadas.

```sql
CREATE TABLE public.processo_andamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  processo_id UUID REFERENCES public.processos(id) ON DELETE CASCADE,
  numero_processo TEXT NOT NULL,
  tribunal TEXT,
  data_movimentacao TIMESTAMPTZ,
  descricao TEXT NOT NULL,
  tipo TEXT,
  fonte TEXT DEFAULT 'datajud',
  created_at TIMESTAMPTZ DEFAULT now()
);
```

Adicionar colunas `ultima_consulta_tribunal` e `status_consulta` na tabela `processos`.

---

### Parte 2 — Edge Function: Consulta DataJud

**Arquivo:** `supabase/functions/consulta-tribunal/index.ts`

- Recebe `numero_processo` e opcionalmente `tribunal`
- Identifica o tribunal pelo padrão CNJ (segmento de justiça + UF)
- Consulta a API DataJud no endpoint correto (ex: `api-publica.datajud.cnj.jus.br/api_publica_tjma/_search`)
- Retorna movimentações ordenadas por data
- Salva resultado em `processo_andamentos`
- Atualiza `processos.ultima_consulta_tribunal` e `status_consulta`

Mapeamento CNJ completo:
- Justiça Estadual (8): TJAC, TJAL, TJAP, TJAM, TJBA, TJCE, TJDFT, TJES, TJGO, TJMA, TJMT, TJMS, TJMG, TJPA, TJPB, TJPR, TJPE, TJPI, TJRJ, TJRN, TJRS, TJRO, TJRR, TJSC, TJSP, TJSE, TJTO
- Justiça Federal (5): TRF1-TRF6
- Justiça do Trabalho (5): TRT1-TRT24
- Tribunais Superiores: STF, STJ, TST

Secret necessário: `DATAJUD_API_KEY` (chave gratuita do CNJ)

---

### Parte 3 — Rewrite do Frontend: Andamentos.tsx

**Arquivo:** `src/pages/juridico/Andamentos.tsx`

Layout com duas seções:

**Seção 1 — Processos Monitorados (tabela)**
- Puxa da tabela `processos` (dados locais)
- Colunas: Número, Tribunal (auto-detectado pelo CNJ), Cliente, Último Andamento, Data, Status da Consulta
- Botão "Atualizar" individual por processo
- Botão "Atualizar Todos" no header
- Status visual: Atualizado (verde), Erro (vermelho), Nunca consultado (cinza)

**Seção 2 — Detalhes / Timeline (ao clicar num processo)**
- Linha do tempo vertical com todas as movimentações do `processo_andamentos`
- Destaque visual para Decisões, Audiências, Sentenças (usando `traduzirAndamento`)
- Explicação simplificada ao lado de cada movimentação

**Filtros:**
- Busca por número/cliente
- Filtro por tribunal
- Filtro por período

**Exportação:** manter ExportButtons existentes

---

### Parte 4 — Identificação Automática de Tribunal

Criar utilitário `src/lib/cnj-parser.ts`:

```typescript
// Extrai segmento de justiça e UF do número CNJ
// Formato: NNNNNNN-DD.AAAA.J.TR.OOOO
// J = justiça (5=federal, 8=estadual, 5=trabalho)
// TR = tribunal/UF
export function parseCNJ(numero: string): { justica: string; tribunal: string; endpoint: string }
```

Mapeia automaticamente para o endpoint correto do DataJud.

---

### Parte 5 — Atualização Automática (Cron)

Usar `pg_cron` + `pg_net` para chamar a edge function a cada 6 horas, processando apenas processos com `status = 'em_andamento'`.

---

### Resumo de Arquivos

| Acao | Arquivo |
|------|---------|
| Migration | Tabela `processo_andamentos` + colunas em `processos` |
| Criar | `supabase/functions/consulta-tribunal/index.ts` — consulta DataJud |
| Criar | `src/lib/cnj-parser.ts` — parser de número CNJ |
| Reescrever | `src/pages/juridico/Andamentos.tsx` — nova UI com timeline |
| Secret | `DATAJUD_API_KEY` — chave gratuita do CNJ |
| Config | `supabase/config.toml` — registrar nova function |
| Cron | Agendamento via pg_cron para atualização automática |

---

### Pré-requisito

Antes de implementar, será necessário cadastrar a **API Key do DataJud** (gratuita, obtida em https://datajud-wiki.cnj.jus.br/). Vou solicitar essa chave antes de prosseguir com o código.

