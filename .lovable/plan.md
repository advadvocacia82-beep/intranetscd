Objetivo: corrigir o fluxo de lançamentos financeiros para que o que você salva no menu chegue no ADVBox com os mesmos dados corretos, especialmente cliente, valor, categoria, centro de custo e processo, além de eliminar os erros de sincronização.

O que vou ajustar

1. Corrigir o payload enviado ao ADVBox
- Revisar a função `push-advbox-transaction` para enviar todos os campos certos do lançamento manual.
- Incluir suporte explícito a `customers_id` quando a pessoa escolhida no formulário for um cliente ADVBox.
- Manter `lawsuit_id` quando houver processo selecionado.
- Garantir que `cost_centers_id`, `categories_id`, `users_id` e `debit_account` sejam resolvidos sem inconsistência.
- Ajustar a captura do ID retornado pelo ADVBox: hoje a resposta real vem como `transactions_id`, mas a função só tenta salvar `id`/`data.id`, o que pode deixar o lançamento como se não tivesse sido vinculado corretamente.

2. Persistir os IDs ADVBox no lançamento local
- Adicionar no banco colunas próprias para guardar o vínculo técnico do lançamento com ADVBox, em vez de depender só do nome:
  - `advbox_customer_id`
  - opcionalmente `advbox_cost_center_id`/`advbox_category_id` como cache técnico quando fizer sentido
- Ao criar/editar um lançamento, salvar o ID do cliente ADVBox selecionado.
- Isso permite enviar o cliente certo para o ADVBox mesmo que o nome mude ou haja nomes parecidos.

3. Corrigir o formulário de novo lançamento
- Trocar a origem das opções de centro de custo e categoria para priorizar os mapas oficiais baixados de `/settings`, não os valores “distinct” de `advbox_financial_sync`.
- Hoje o centro de custo mostrado no formulário pode vir de dados antigos/importados e não necessariamente do cadastro oficial do ADVBox.
- Manter busca e criação inline, mas com comportamento consistente:
  - se o item já existe no mapeamento ADVBox, usar ele
  - se for novo/local, criar localmente e deixá-lo pendente de mapeamento
- Garantir que o status inicial não fique incorreto depois do salvamento.

4. Corrigir o formulário de edição
- Fazer o mesmo alinhamento no `EditarLancamentoDialog`:
  - categorias filtradas pelo tipo correto
  - centros de custo vindos do mapeamento oficial ADVBox
  - preservação do cliente ADVBox e do processo ao editar
- Reenviar corretamente para atualização no ADVBox sem perder vínculos.

5. Corrigir divergência de valor
- Validar a transformação do valor no fluxo manual para garantir que o ADVBox receba exatamente o valor salvo.
- Verificar parcelamento e juros para que não seja aplicado valor maior do que o preenchido quando o lançamento é simples.
- Conferir também se a importação de volta do ADVBox não está criando uma segunda linha que faz parecer que o valor “subiu”.

6. Evitar duplicidade entre envio manual e importação de volta
- O cenário atual mostra forte sinal de duplicidade: o lançamento manual foi enviado com `999,87`, mas a tabela local também mostra outro item vindo do ADVBox com outro valor/descrição.
- Vou ajustar o vínculo entre push e import para que:
  - o lançamento enviado grave corretamente o `advbox_transaction_id`
  - a importação reconheça esse vínculo e atualize o mesmo registro, em vez de criar outro
- Isso é essencial para o menu ficar estável e “100% funcional”.

7. Melhorar a resolução de centro de custo
- Hoje o push já consegue achar `cost_centers_id`, mas o formulário ainda não está puxando do lugar certo.
- Vou unificar a lógica para que o centro de custo exibido e o centro enviado sejam baseados no mesmo mapeamento oficial `advbox_cost_centers_map`.
- Também vou revisar criação automática de `centros_custo` locais para não gerar nomes divergentes do ADVBox.

8. Revisar importação financeira do ADVBox
- Ajustar `sync-advbox-financial` para também considerar centro de custo oficial quando importar lançamentos do ADVBox.
- Hoje vários lançamentos importados entram sem `centro_custo_id`, então o menu perde consistência entre o que veio do ADVBox e o que foi lançado aqui.
- Vou mapear `cost_center` importado para `centros_custo`/`advbox_cost_centers_map` localmente.

9. Ajustes de interface para operação segura
- Mostrar no formulário, de forma clara, quando categoria/centro de custo vêm do ADVBox oficial.
- Melhorar mensagens de erro de sync para dizer exatamente o que faltou e em qual campo.
- Garantir que o usuário não selecione combinações inválidas sem feedback.

Detalhes técnicos
- Arquivos principais a ajustar:
  - `src/components/financeiro/NovoLancamentoDialog.tsx`
  - `src/components/financeiro/EditarLancamentoDialog.tsx`
  - `src/components/financeiro/AdvboxMappingPanel.tsx`
  - `src/hooks/useAdvboxMappings.ts`
  - `src/hooks/useFinanceiroLocal.ts`
  - `supabase/functions/push-advbox-transaction/index.ts`
  - `supabase/functions/sync-advbox-financial/index.ts`
- Mudanças de banco via migration para persistir IDs ADVBox necessários no lançamento.
- Depois da implementação, vou validar o fluxo completo:
  1) criar lançamento manual
  2) enviar ao ADVBox
  3) confirmar ID retornado e salvo
  4) rodar importação
  5) confirmar que não duplica e que cliente/valor/centro permanecem corretos

Problemas confirmados na investigação
- O push está enviando `name`, `amount`, `categories_id`, `cost_centers_id`, etc., mas não envia `customers_id`.
- O retorno do ADVBox veio como `{"success":true,"transactions_id":14756249}`, porém a função não está lendo `transactions_id` para salvar no banco.
- O formulário novo ainda monta categoria/centro com base em dados distintos de `advbox_financial_sync`, em vez de usar só o cadastro oficial sincronizado de `/settings`.
- Há indício de duplicação entre o lançamento manual e a importação financeira posterior, o que explica parte da percepção de valor incorreto e preenchimento inconsistente.

Se você aprovar, eu implemento essas correções agora e deixo o fluxo de lançamento/sincronização consistente de ponta a ponta.