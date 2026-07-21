## Plano de correção do Portal do Cliente com ADVBox

### Diagnóstico confirmado
- Os clientes do Portal têm CPF válido e existem no cache do ADVBox por CPF.
- Exemplo confirmado no banco:
  - **SUELI PEREIRA DIAS**: CPF encontrado no ADVBox, **18 processos** no cache.
  - **LEONARDO RIBEIRO DE ARAUJO**: CPF encontrado no ADVBox, **5 processos** no cache.
- Mesmo assim, o Portal mostra **0 processos**, porque a sincronização não está sendo efetivamente executada a partir do botão/fluxo atual.
- Também encontrei que a ação individual “Vincular processos (ADVBox)” apenas dispara a função em background e retorna sucesso antes de confirmar se vinculou algo.

### O que vou ajustar

1. **Corrigir a sincronização individual no painel administrativo**
   - Alterar a ação “Vincular processos (ADVBox)” para chamar a função de sincronização e aguardar o resultado real.
   - Mostrar mensagem clara com quantidade de processos e andamentos importados.
   - Atualizar a tabela imediatamente após concluir.

2. **Garantir o cruzamento por CPF normalizado**
   - Manter a prioridade por CPF do cliente do Portal.
   - Buscar no ADVBox comparando CPF/documento sem pontos, traços ou espaços.
   - Salvar o `advbox_client_id` encontrado no cadastro do cliente do Portal.

3. **Importar processos com número CNJ**
   - Buscar os processos no ADVBox pelo cliente encontrado via CPF.
   - Gravar em “Processos Vinculados” o número CNJ (`numero_processo`) e demais dados disponíveis: tipo de ação, tribunal, comarca, vara, responsável, status e última atualização.
   - Quando o número CNJ principal estiver vazio, usar fallback dos dados brutos do ADVBox para não deixar o processo invisível.

4. **Importar andamentos processuais**
   - Buscar os andamentos do ADVBox para cada processo vinculado.
   - Gravar no Portal com data, texto original e identificação do andamento para evitar duplicidade.
   - Se o processo não tiver andamento no cache, ele ainda aparecerá na lista de processos.

5. **Corrigir o botão global “Sincronizar clientes, processos e andamentos do ADVBox”**
   - Fazer o botão exibir resultado detalhado por cliente.
   - Invalidar e recarregar as consultas de Clientes, Processos Vinculados e visão do cliente depois da sincronização.

6. **Validar com dados reais**
   - Testar a função com os clientes já visíveis na tela.
   - Confirmar que os processos aparecem em “Processos Vinculados”.
   - Confirmar que o portal individual do cliente passa a listar processos e andamentos.

### Arquivos que serão alterados
- `supabase/functions/portal-admin-cliente/index.ts`
- `supabase/functions/portal-sync-processos/index.ts`
- `src/pages/portal-admin/Clientes.tsx`
- Se necessário para exibição final: página do portal do cliente/processos vinculados correspondente.

### Resultado esperado
- Ao clicar em sincronizar, o sistema usa o CPF do cliente, localiza o cliente no ADVBox, importa os processos com CNJ e importa os andamentos.
- A coluna “Processos” deixa de ficar zerada quando há processos no ADVBox.
- O cliente consegue visualizar seus processos e movimentações no Portal.