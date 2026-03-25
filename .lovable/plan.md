## Plano: Refatorar Resumo Técnico com Retry e Prompt Atualizado  
usa a api do datajud nesse menu 

### O que será feito

1. **Edge Function `consulta-tribunal**` — Adicionar retry automático (até 2 tentativas) quando a API DataJud falhar com erro temporário (429, 500, 502, 503)
2. **Edge Function `ai-legal**` — Substituir o prompt `resumo-estrategico` pelo novo prompt fornecido pelo usuário (mais direto e com regras mais claras)
3. **Frontend `ResumoTecnico.tsx**` — Adicionar retry automático na busca do processo (1 tentativa extra em caso de falha), melhorar mensagens de erro e adicionar logs de debug padronizados

### Alterações detalhadas

#### 1. `supabase/functions/consulta-tribunal/index.ts`

Adicionar função `fetchWithRetry` que tenta até 2x em caso de erro 429/5xx antes de falhar. Aplicar no `queryDataJud`.

#### 2. `supabase/functions/ai-legal/index.ts`

Substituir o texto do prompt `resumo-estrategico` (linhas 90-224) pelo novo prompt fornecido pelo usuário. Mantém a mesma estrutura de 11 seções mas com instruções mais diretas e objetivas (sem emojis nos títulos de seção, com regras "PROIBIDO" e "OBRIGATÓRIO" mais claras).

#### 3. `src/pages/juridico/ResumoTecnico.tsx`

- Adicionar retry automático: se `consulta-tribunal` falhar, tentar 1x mais após 2 segundos
- Adicionar `console.log("CNJ:", cnj)`, `console.log("Dados processo:", data)`, `console.log("Resumo IA:", resultado)` conforme solicitado
- Tratar erro de API com mensagem específica por tipo (rede, autenticação, sem dados)
- Manter toda a estrutura visual existente (que já está correta)

### Arquivos


| Arquivo                                         | Ação                                       |
| ----------------------------------------------- | ------------------------------------------ |
| `supabase/functions/consulta-tribunal/index.ts` | Adicionar retry em falhas temporárias      |
| `supabase/functions/ai-legal/index.ts`          | Atualizar prompt `resumo-estrategico`      |
| `src/pages/juridico/ResumoTecnico.tsx`          | Adicionar retry, logs e tratamento de erro |
