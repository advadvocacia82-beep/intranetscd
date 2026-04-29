# Ajustes em Publicações DJE

## Problemas identificados

1. **Erro "DataJud: Failed to send a request to the Edge Function"** ao clicar em "Buscar no DataJud" — a função quebra no boot quando `DATAJUD_API_KEY` está presente mas a query genérica `match_all` é rejeitada pela API do CNJ (DataJud exige filtro mínimo, geralmente número de processo ou OAB/parte). Hoje, sem `numeroProcesso`, a função monta `match_all` que retorna `400`/`403` e em alguns casos a Edge Function devolve erro sem CORS, gerando o "Failed to send".
2. **Cron com lista hardcoded de 3 advogados** (Sueli, Rafael, Guilherme) e tribunais fixos — usuário quer somente **Sueli Pereira Dias** por padrão e cadastro futuro pelo admin.
3. Falta de página administrativa simples para cadastrar advogados monitorados.

## O que será feito

### 1. Nova tabela `dje_advogados_monitorados`
Tabela leve (id, nome, oab, tribunais[], ativo, created_by, created_at). Com RLS: leitura para autenticados, escrita só para admin. Seed inicial com **Sueli Pereira Dias / OAB MA 6.834 / TJMA, TRF1, TRT16**.

### 2. Edge Function `pje-publicacoes` — robustez
- **Sempre retornar 200 com `errors[]`** (nunca lançar em casos de API externa) para evitar o "Failed to send a request".
- **DataJud**: se não houver `numeroProcesso`, usar query mínima válida — `{ "query": { "match": { "tribunal": "<sigla>" } } }` com tamanho 50 — em vez de `match_all`. Se a API responder não-2xx, retornar `data: []` + `errors` claros (com status e trecho do corpo) ao invés de propagar erro.
- Adicionar mais logs (`console.log`) no início e em cada erro para facilitar diagnóstico via Edge Function logs.
- Garantir CORS em todas as respostas (já está, mas reforçar nos catches).

### 3. Edge Function `sync-pje-publicacoes` — melhorar cron
- **Remover lista hardcoded** de advogados e tribunais.
- Ler de `dje_advogados_monitorados` onde `ativo = true`.
- Para cada advogado ativo: chamar `search-comunicapje` (últimos 7 dias).
- Para cada tribunal listado nas linhas ativas (deduplicado): chamar `search-api` do DataJud.
- Logar resumo (advogados/tribunais processados, novas, erros) e retornar JSON com tudo.
- Configurar `pg_cron` para rodar **2x ao dia** (08h e 18h BRT) em vez de execução manual apenas.

### 4. Frontend — nova mini-página de cadastro
- Em `/publicacoes-dje` adicionar **botão "Advogados monitorados"** (visível só para admin via `useUserRole`) que abre um Dialog com:
  - Lista dos advogados cadastrados (nome, OAB, tribunais, toggle ativo, botão excluir).
  - Formulário simples para adicionar novo (nome, OAB, tribunais via multi-select TJMA/TRF1/TRT16/etc.).
- Default do filtro de busca permanece **Sueli Pereira Dias**, mas o select do campo "Advogado" passa a listar dinamicamente os advogados cadastrados.

### 5. Pequenos ajustes UX
- Toast de erro do DataJud passa a mostrar a mensagem real vinda de `errors[]`.
- Quando DataJud retornar 0 e houver erro, exibir aviso amarelo no topo da aba DataJud com o motivo.

## Arquivos afetados

- **Migration nova**: `supabase/migrations/<ts>_dje_advogados_monitorados.sql` (tabela + RLS + seed Sueli).
- **Editar**: `supabase/functions/pje-publicacoes/index.ts` (query DataJud + tratamento de erro).
- **Editar**: `supabase/functions/sync-pje-publicacoes/index.ts` (ler tabela, remover hardcode).
- **Editar**: `src/pages/PublicacoesDJE.tsx` (toast de erro + dialog de admin + listar advogados do banco).
- **SQL separado (insert tool)**: agendar `pg_cron` 2x/dia chamando `sync-pje-publicacoes`.

## Resultado esperado

- Botão "Buscar no DataJud" para de exibir "Failed to send" — em pior caso mostra um aviso claro do tipo "DataJud TJMA HTTP 400: ...".
- Cron sincroniza somente Sueli automaticamente 2x ao dia.
- Admin pode cadastrar/remover novos advogados pela interface, sem editar código.
