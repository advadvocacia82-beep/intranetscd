

## Plano: API de Jurisprudência Exclusiva + Revisão de Todos os Agentes

### Escopo da Análise

Revisei todos os 9 agentes de IA do sistema:

| Agente | Arquivo | Status |
|--------|---------|--------|
| Análise de Contratos | `AnaliseContratos.tsx` | OK - loading, erros, download |
| Pesquisa Jurisprudencial | `PesquisaJurisprudencialAvancada.tsx` | Precisa de API dedicada |
| Elaboração de Pareceres | `ElaboracaoPareceres.tsx` | OK |
| Revisão de Peças | `RevisaoPecas.tsx` | OK |
| Processamento de Documentos (RotaDoc) | `ProcessamentoDocumentos.tsx` | OK |
| Assistente de IA | `AssistenteIA.tsx` | OK - chat + redação |
| Análise Preditiva | `AnalisePreditiva.tsx` | OK |
| Geração de Peças | `Pecas.tsx` | OK |
| Sumarização | `Sumarizacao.tsx` | OK |
| Chatbot | `Chatbot.tsx` | OK |
| Transcrição | `Transcricao.tsx` | Depende de ELEVENLABS_API_KEY (não configurada) |

**Conclusão da revisão**: Todos os agentes têm loading, tratamento de erros e fluxo completo input→processamento→output. A estrutura é consistente. O único agente que precisa de mudança real é a **Pesquisa Jurisprudencial**, que atualmente usa IA genérica (`advanced-jurisprudence` prompt) e deve passar a usar uma API de jurisprudência real.

---

### Parte 1 — API de Jurisprudência para Pesquisa Jurisprudencial

#### 1.1 Edge Function `jurisprudencia-search` (nova)

Criar edge function exclusiva que:
- Recebe `query`, `tribunal`, `tipoProcesso`, `relator`, `periodoInicio`, `periodoFim`, `assunto`, `excluirTermos`
- Chama a API externa configurada via `JURISPRUDENCIA_API_URL` + `JURISPRUDENCIA_API_KEY`
- Implementa retry automático (1 tentativa extra em caso de falha)
- Retorna os resultados da API
- Se a API falhar após retry, faz fallback para a IA (`advanced-jurisprudence` prompt do `ai-legal`) para manter funcionalidade
- CORS headers padrão

#### 1.2 Solicitar secrets ao usuário

Usar o `add_secret` tool para pedir:
- `JURISPRUDENCIA_API_URL` — URL base da API
- `JURISPRUDENCIA_API_KEY` — Chave de autenticação

#### 1.3 Atualizar `PesquisaJurisprudencialAvancada.tsx`

- Trocar `callAI({ type: "advanced-jurisprudence" })` por chamada direta à nova edge function `jurisprudencia-search`
- Manter loading, erros, favoritos
- Adicionar tratamento: API não configurada → mensagem clara; resposta vazia → "nenhum resultado encontrado"
- Manter fallback visual se a API não retornar resultados

#### 1.4 Manter isolamento

A edge function `ai-legal` NÃO será alterada. O prompt `advanced-jurisprudence` continuará lá apenas como fallback interno da nova function.

---

### Parte 2 — Ajuste na Transcrição (ELEVENLABS_API_KEY)

A função `elevenlabs-transcribe` verifica `ELEVENLABS_API_KEY`, que não aparece nos secrets configurados. Vou:
- Verificar se o connector ElevenLabs pode ser usado (há um connector disponível)
- Ou solicitar a chave ao usuário

---

### Arquivos

| Ação | Arquivo |
|------|---------|
| Criar | `supabase/functions/jurisprudencia-search/index.ts` |
| Editar | `src/pages/ia/PesquisaJurisprudencialAvancada.tsx` — trocar chamada para nova edge function |
| Secrets | Solicitar `JURISPRUDENCIA_API_URL` e `JURISPRUDENCIA_API_KEY` |

