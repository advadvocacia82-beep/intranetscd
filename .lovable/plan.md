Vou ajustar o fluxo financeiro para que a conta bancária seja resolvida automaticamente, a sincronização com o ADVBox funcione no cadastro/edição, e a importação do ADVBox passe a preencher as contas corretamente.

1. Corrigir a lógica de conta bancária no menu de lançamentos

- Fazer o cadastro de lançamento usar uma conta bancária real em `conta_origem_id`, em vez de deixar a escolha “Asaas / ADVBox / Dinheiro / Cartão” só como rótulo visual.
- Definir prioridade automática para a conta do lançamento:
  1. conta local chamada “Asaas” já vinculada ao ADVBox,
  2. conta local com vínculo ativo ao ADVBox (`advbox_account_id` ou mapeamento preenchido),
  3. fallback controlado para uma conta já integrada,
  4. se nada existir, manter pendente com erro claro.
- Aplicar a mesma regra no diálogo de edição, para que editar e reenviar funcione sem recriar o registro.
- Exibir melhor no formulário qual conta foi assumida automaticamente.

2. Ajustar a sincronização automática Intranet → ADVBox

- Revisar `NovoLancamentoDialog` para que novos lançamentos já saiam com `conta_origem_id` correto quando a origem for Asaas/ADVBox.
- Garantir que o lançamento continue sincronizando automaticamente ao salvar, mas com os campos mínimos corretamente preparados para evitar pendências desnecessárias.
- Revisar a edge function `push-advbox-transaction` para resolver a conta bancária com mais inteligência:
  - primeiro pelo vínculo direto da conta local,
  - depois pelo mapeamento de nome,
  - depois pelo fallback configurado.
- Melhorar a mensagem de erro de pendência para separar claramente:
  - falta no lançamento,
  - falta no mapeamento,
  - falta de conta integrada disponível.

3. Corrigir a importação “puxa tudo do ADVBox”

- Ajustar `sync-advbox-financial` para aproveitar melhor os identificadores de conta vindos do ADVBox (`bank_account_id`, `bank_id`, `account_id`, `debit_bank`, `credit_bank`).
- Quando o ADVBox enviar ID numérico da conta mas não enviar nome legível, criar/atualizar a conta local e o mapeamento com um nome técnico temporário, em vez de deixar `conta_origem_id` nulo.
- Preencher/atualizar `advbox_bank_accounts_map` com os dados descobertos durante a importação.
- Preparar um reparo para os lançamentos já importados do ADVBox que hoje estão sem `conta_origem_id`, reaproveitando os dados já guardados em `advbox_financial_sync`.

4. Ajustar UX do menu para reduzir erro operacional

- Melhorar o menu de lançamentos para deixar visível quando a conta foi atribuída automaticamente.
- Ajustar os tooltips/status de pendência para orientar a ação correta: editar lançamento, preencher mapeamento ou revisar conta integrada.
- Se necessário, incluir a conta bancária na listagem ou em detalhes rápidos da linha para facilitar conferência.

5. Normalizar dados e mapeamentos existentes

- Criar/ajustar as contas locais necessárias para o fluxo novo funcionar de forma consistente.
- Sincronizar melhor a relação entre `fin_contas`, `advbox_bank_accounts_map` e os IDs reais do ADVBox.
- Corrigir o caso atual do Leonardo e dos demais pendentes usando a lógica nova.

6. Validar ponta a ponta

- Testar um lançamento novo com conta Asaas.
- Testar edição + reenviar em um lançamento pendente.
- Testar a importação do ADVBox e verificar se as contas passam a ser associadas corretamente.
- Confirmar no banco e nos logs se os pendentes diminuíram e se o ADVBox passou a receber os dados completos.

Detalhes técnicos

- Frontend principal: `src/components/financeiro/NovoLancamentoDialog.tsx`, `src/components/financeiro/EditarLancamentoDialog.tsx`, `src/pages/financeiro/Lancamentos.tsx`.
- Hooks/painéis: `src/hooks/useAdvboxMappings.ts`, `src/hooks/useFinanceiroLocal.ts`, `src/components/financeiro/AdvboxMappingPanel.tsx`.
- Backend: `supabase/functions/push-advbox-transaction/index.ts`, `supabase/functions/sync-advbox-financial/index.ts`.
- Se eu precisar estruturar melhor a consistência dos dados, incluo uma migration para apoiar o vínculo automático entre conta local e conta do ADVBox.

O que já confirmei na base

- Hoje a sync automática já existe, mas quebra por falta de conta/mapeamento.
- A escolha “Asaas” no formulário novo não garante `conta_origem_id`.
- Existe conta local `sueli`, mas ela não está vinculada ao ID real do ADVBox. uusar alguma conta do advbox 
- O mapa de contas do ADVBox está sem IDs preenchidos.
- Os lançamentos importados do ADVBox estão entrando sem conta bancária associada.

Assim que você aprovar, eu implemento os ajustes e faço a validação completa do fluxo.  
faz o menu todo agora sem erros ajusta tudo de uma vez 