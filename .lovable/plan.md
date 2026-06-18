## Plano de correção do Painel ADVBOX

1. **Corrigir a sincronização ADVBOX**
   - Verificar se as edge functions `advbox-sync-cadastros` e `advbox-sync-transactions` estão realmente implantadas no backend.
   - Ajustar os endpoints usados na sincronização de cadastros, porque a falha atual indica problema na função chamada pelo botão da aba **Sincronização**.
   - Melhorar o retorno de erro na tela para mostrar se o problema é token ausente, endpoint ADVBOX inválido, função não implantada ou falha de banco.
   - Manter o salvamento nas tabelas locais já criadas: contas/cartões, categorias, centros de custo, pessoas/clientes e `fin_lancamentos`.

2. **Garantir que a conta Asaas apareça em Conta/cartão**
   - Ajustar a identificação da conta Asaas no cache de contas ADVBOX.
   - Se a conta vier com outro nome/campo pela API, salvar `is_asaas = true` quando os dados do ADVBOX indicarem conta vinculada ao Asaas.
   - Manter a regra: a seção **Gerar cobrança** aparece apenas em Receita + conta Asaas + não interno.

3. **Gerar boleto/carnê imediatamente no mesmo fluxo**
   - Ajustar o modal **Novo lançamento** para, após salvar, permanecer aberto e exibir imediatamente o resultado da cobrança Asaas.
   - Para boleto único: mostrar botão/link do boleto e da fatura na mesma aba do modal, sem depender de recarregar ou ir para outra página.
   - Para carnê: gerar o parcelamento no Asaas e exibir o link do carnê/PDF imediatamente no mesmo modal.
   - Para Pix: manter a criação do Pix e exibir QR Code/copia-e-cola quando retornado.
   - Salvar o vínculo `asaas_charge_id` em `fin_lancamentos` e manter o registro também em `asaas_charges`.

4. **Criar menu principal Asaas**
   - Adicionar **Asaas** como menu principal independente na sidebar, usando o mesmo padrão visual dos menus principais.
   - Direcionar para a rota já existente de cobranças/transações Asaas, sem remover o menu financeiro antigo.
   - Se necessário, ajustar o título da página para deixar claro que ali ficam as transações/cobranças do Asaas.

5. **Melhorar a aba Transações do Painel ADVBOX**
   - Adicionar filtro de período com padrão **Mês atual**.
   - Permitir filtro por data usando vencimento, pagamento ou competência.
   - Exibir corretamente: vencimento, data de pagamento, competência, pessoa, descrição, categoria, centro de custo, conta, origem, status, valor e cobrança Asaas vinculada.
   - Consolidar dados de `fin_lancamentos` com informações de `asaas_charges` quando houver `asaas_charge_id`, para mostrar status e datas atualizadas do Asaas.

6. **Sincronização Asaas para o novo menu e painel**
   - Reaproveitar a estrutura Asaas existente do sistema.
   - Garantir que as cobranças lançadas pelo Painel ADVBOX apareçam no menu **Asaas**.
   - Garantir que as transações Asaas vinculadas apareçam também na aba **Transações** do Painel ADVBOX.

7. **Validação final**
   - Testar manualmente os botões de sincronização de cadastros e transações.
   - Testar novo lançamento com: não gerar cobrança, boleto, carnê parcelado e Pix.
   - Conferir se Financeiro antigo continua intacto.
   - Conferir se Painel ADVBOX e Asaas ficam visualmente independentes na navegação.

## Arquivos previstos

- `src/components/financeiro/painel/NovoLancamentoAdvboxDialog.tsx`
- `src/components/financeiro/painel/BoletoViewer.tsx`
- `src/components/financeiro/painel/TransacoesTab.tsx`
- `src/components/financeiro/painel/SincronizacaoTab.tsx`
- `src/hooks/useAdvboxCache.ts`
- `src/components/layout/AppSidebar.tsx`
- `src/App.tsx` se for necessária uma rota dedicada para Asaas
- `supabase/functions/advbox-sync-cadastros/index.ts`
- `supabase/functions/advbox-sync-transactions/index.ts`
- `supabase/functions/asaas-create-charge/index.ts`
- Migração de banco apenas se faltar coluna/índice necessário para filtrar ou relacionar Asaas com `fin_lancamentos`.