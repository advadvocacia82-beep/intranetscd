## Plano de correção dos duplicados em Transações

### Diagnóstico encontrado
- Os exemplos do print continuam duplicados porque a correção anterior só removia “pais” quando a soma das parcelas já existentes aparecia completa no mês.
- Em vários casos só existe a parcela do mês atual na tela, mas a descrição informa o total de parcelas. Ex.: Ádila tem “Parcela 1 de 12” de R$ 870,17; o total esperado é R$ 10.442,04, praticamente igual ao lançamento pai de R$ 10.442,00.
- Januário, Ádila e Reinaldo são lançamentos criados pela intranet e empurrados ao ADVBox (`_origin: intranet_push`), depois voltaram pela sincronização como lançamento pai. Então a duplicação nasce no fluxo da intranet/integração, não como cobrança parcelada isolada.
- Valda aparece com três lançamentos de R$ 1.296,80 no mesmo vencimento: um local sem ADVBox e dois registros vinculados ao ADVBox, ambos marcados como origem de push da intranet. Isso indica reenvio/duplicação do mesmo lançamento.
- Também há duplicidade entre Asaas e ADVBox em parcelas vindas de conta/banco “ASAAS”, como Denilson e Elaine, porque o mesmo recebível aparece nas duas fontes.

### Correção proposta
1. **Auditoria completa dos pendentes do mês**
   - Rodar uma consulta de varredura para todos os pendentes de julho/2026, não só os nomes enviados.
   - Classificar cada duplicidade em:
     - `pai_parcela`: valor total duplicando parcela(s) Asaas.
     - `mesmo_valor`: mesmo cliente, vencimento e valor repetidos.
     - `asaas_advbox`: parcela Asaas duplicada por transação ADVBox com banco/descrição Asaas.
     - `intranet_push_repetido`: reenvio do mesmo lançamento pela intranet.

2. **Limpeza de dados com auditoria**
   - Remover os lançamentos duplicados atuais da base, gravando cada remoção em `fin_audit_log` com motivo claro.
   - Preservar sempre o lançamento mais confiável:
     - Parcela Asaas quando existir cobrança Asaas.
     - Um único registro quando houver duplicidade exata de mesmo valor.
     - O lançamento pai só fica se não houver parcela/cobrança correspondente.
   - Informar no log se o item removido veio de push da intranet ou se parece estar também no ADVBox.

3. **Correção definitiva da exibição**
   - Ajustar `consolidarLancamentos.ts` para esconder pais cujo valor bata com `valor_da_parcela × total_de_parcelas`, mesmo quando só a parcela do mês atual está carregada.
   - Ajustar o dedupe para também remover duplicidade Asaas × ADVBox quando a transação ADVBox representa a mesma cobrança do Asaas.

4. **Proteção contra regressão no backend**
   - Atualizar a trigger `fin_lancamentos_prevent_parent_duplicate` para bloquear novo “pai” duplicado quando já existir parcela cujo valor × quantidade total bate com o valor total.
   - Criar uma proteção adicional contra reenvio do mesmo lançamento: mesmo cliente + vencimento + valor + descrição normalizada não deve gerar múltiplos registros pendentes equivalentes.
   - Ajustar a função de sync/push do ADVBox para reconhecer duplicidade por fingerprint normalizado antes de criar ou reimportar um lançamento.

5. **Diagnóstico visível para conferência**
   - Melhorar o bloco de diagnóstico da aba Transações para mostrar quantos itens foram ocultados por consolidação e por qual categoria.
   - Isso ajuda a verificar rapidamente se ainda existem duplicidades sem precisar somar manualmente.

6. **Validação final**
   - Conferir especificamente Januário, Ádila, Valda e Reinaldo.
   - Conferir todos os pendentes do mês por consulta geral.
   - Confirmar que os totais da aba Transações não contam lançamentos pai duplicados nem duplicidade Asaas/ADVBox.

### Resultado esperado
- Na aba **Financeiro > Transações > Pendentes do mês**, não deve aparecer simultaneamente o valor total e a parcela do mesmo acordo.
- Valda e casos semelhantes ficam com apenas um lançamento válido.
- Se a origem real estiver no ADVBox, a auditoria indicará quais IDs/lançamentos precisam ser corrigidos lá; se for duplicação da intranet, o sistema passa a bloquear a reincidência.