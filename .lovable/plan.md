## Plano para corrigir por completo o menu Publicações DJE

### Diagnóstico encontrado
- A busca no Comunica PJe está retornando sucesso na API, mas não está persistindo os registros corretamente.
- O snapshot de rede mostra exatamente o problema: a chamada `search-comunicapje` respondeu `total: 40`, `novas: 40`, porém `data: []` e `totalCount: 0`.
- Os logs da função mostram a causa principal: falha de upsert por violação do check `publicacoes_dje_tipo_comunicacao_check`.
- Hoje a tabela aceita apenas `CI`, `IN` e `NT`, mas o Comunica PJe está enviando valores fora desse padrão; por isso encontra publicações, mas não salva.
- A tela depois recarrega do cache local e acaba mostrando só DataJud, porque o banco não recebeu os itens do PJe.
- O histórico manual também está inconsistente: a tabela `dje_sync_historico` só aceita insert via `service_role`, mas a página tenta gravar histórico direto do frontend.
- Há ainda um ajuste estrutural na função local: a paginação está sendo lida do lugar errado no payload (`filters.page` em vez de `body.page`/`body.pageSize`).

### O que vou implementar
1. Corrigir a persistência do Comunica PJe
- Normalizar `tipoComunicacao` do retorno externo para os códigos válidos do sistema (`CI`, `IN`, `NT`) antes do upsert.
- Aplicar a mesma normalização tanto na busca manual quanto na sincronização automática do cron.
- Garantir logs mais claros quando algum item vier com tipo inesperado.

2. Corrigir a carga e exibição das publicações
- Ajustar `search-local` para usar paginação corretamente.
- Garantir que a resposta local reflita todas as publicações persistidas da fonte correta.
- Reforçar o reload após busca manual para não depender de estado em memória inconsistente.
- Revisar contadores das abas e filtros para que o total exibido bata com o que foi salvo.

3. Reorganizar a tela para ficar legível e fácil de entender
- Aproximar a experiência do projeto de referência no que funciona bem: fluxo claro de busca, feedback visível e leitura mais direta dos resultados.
- Melhorar o bloco de status no topo com resumo por fonte e quantidade encontrada/carregada.
- Ajustar mensagens de vazio para diferenciar claramente:
  - nada encontrado na API
  - encontrado mas não salvo
  - salvo mas filtrado
  - cache local vazio

4. Consertar histórico de execuções
- Mover o registro de histórico para o backend quando necessário, em vez de depender do frontend para inserir em tabela protegida.
- Garantir que cada execução manual e cada cron grave:
  - origem
  - status geral
  - tribunais com sucesso/falha
  - total encontrado
  - total salvo
  - erros
  - duração
- Fazer o painel mostrar corretamente a última execução e o detalhamento por tribunal.

5. Revisar o cron diário
- Validar o fluxo do `sync-pje-publicacoes` com a mesma regra de normalização e persistência.
- Garantir que o cron não marque sucesso se encontrou itens mas falhou ao salvar.
- Garantir que o histórico do cron reflita erro parcial/total de forma confiável.

6. Ajustes extras de robustez
- Deduplicação e consistência dos hashes quando houver variações mínimas do mesmo evento.
- Melhor tratamento de encoding/HTML no conteúdo para leitura humana.
- Mensagens de toast mais precisas, separando “encontrado”, “salvo”, “já existia” e “falhou”.

### Arquivos que devem ser revisados
- `src/pages/PublicacoesDJE.tsx`
- `src/components/dje/HistoricoSyncPanel.tsx`
- `supabase/functions/pje-publicacoes/index.ts`
- `supabase/functions/sync-pje-publicacoes/index.ts`
- nova migration para ajuste de histórico e, se necessário, endurecimento/normalização da regra de tipos

### Detalhes técnicos
- Criar função utilitária de normalização de tipo de comunicação:
  - exemplos esperados: `INTIMACAO`, `INTIMAÇÃO`, `IN` → `IN`
  - `CITACAO`, `CITAÇÃO`, `CI` → `CI`
  - `NOTIFICACAO`, `NOTIFICAÇÃO`, `NT`, demais genéricos → `NT`
- Corrigir leitura de paginação em `search-local`.
- Registrar histórico no backend para evitar conflito com RLS.
- Revisar se a resposta do backend deve retornar:
  - `encontradas`
  - `salvas_novas`
  - `ja_existentes`
  - `falhas`
  para a UI conseguir explicar o resultado com clareza.

### Resultado esperado após a implementação
- Ao buscar no Comunica PJe, as publicações encontradas passam a aparecer na aba corretamente.
- A aba DataJud e a aba Comunica PJe exibem contagens reais e coerentes.
- O histórico passa a mostrar execuções manuais e do cron com status por tribunal.
- O cron diário volta a rodar com persistência confiável e diagnóstico legível quando houver falha.
- O menu fica mais claro, mais confiável e mais próximo do comportamento bom do projeto de referência.