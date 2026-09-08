# Correção definitiva de vencimento em 2ª via e carnês

## Diagnóstico confirmado
- O fluxo atual já consulta o Asaas pelo `payment_id`, mas ainda há duas brechas: as rotas de impressão escrevem no banco/cache durante a consulta, e o carnê completo baixa o `paymentBook` pronto do Asaas sem validar visualmente o vencimento de cada página.
- A data atual encontrada no código está em carimbos de auditoria/cache e na escolha da “parcela do mês”; não há atribuição direta de `new Date()` ao `dueDate` nas rotas novas. Para garantir o vencimento original no documento, o PDF será composto exclusivamente das vias de cada `payment_id`, após validar `dueDate` ao vivo.
- A interface ainda não mostra a conferência completa antes do carnê completo, e “Imprimir” não está separado de “Baixar PDF”.

## Implementação
1. **Núcleo somente leitura**
   - Isolar regras puras para validar `payment_id`, status, cliente, valor, parcela e `dueDate`.
   - Rejeitar qualquer parcela sem `dueDate` válido ou divergente; registrar em Inconsistências.
   - Remover das rotas de impressão atualizações de cobranças locais e gravação/reuso de PDF em cache. Permanecerão apenas GETs ao Asaas e registros de auditoria/inconsistência.

2. **Segunda via segura**
   - Consultar a cobrança pelo ID exato e obter o PDF oficial da mesma cobrança.
   - Exibir vencimento do Asaas e bloquear ausência/divergência com a mensagem solicitada.
   - Separar “Abrir segunda via”, “Baixar PDF” e “Imprimir”; não incluir envio ao cliente nesse fluxo.
   - Impedir cliques repetidos enquanto a operação estiver em andamento.

3. **Carnê completo e pendente**
   - Criar uma conferência única do carnê com todas as parcelas ordenadas por número e vencimento, mostrando valor, `dueDate`, status e inclusão.
   - “Carnê completo”: incluir todas as parcelas válidas, cada uma conferida pelo próprio `payment_id`.
   - “Carnê pendente”: incluir exclusivamente `PENDING` e `OVERDUE`; excluir pagas, confirmadas, dinheiro, canceladas, excluídas, estornadas e duplicadas.
   - Montar um PDF único a partir dos PDFs oficiais de cada parcela, nunca criar boleto, Pix, cobrança ou novo vencimento.

4. **Auditoria e proteção**
   - Manter logs sem dados sensíveis e adicionar a prova de `dueDate` consultado/incluído.
   - Identificar possíveis duplicidades por cliente, valor, parcela, vencimento e IDs diferentes, sem cancelar nem excluir nada.
   - Verificar por busca estática que as rotas de impressão não alcançam endpoints de criação, atualização ou envio.

5. **Testes e validação**
   - Testes automáticos para vencimento futuro, vencido, pago, carnê parcial/futuro, completo/pendente, clique repetido, sem ID, divergência e virada de mês/ano.
   - Testes de contrato comprovando: somente GET no Asaas; contagem de cobranças invariável; nenhum envio; `dueDate` do PDF igual ao retorno do Asaas; pendente somente `PENDING`/`OVERDUE`.
   - Rodar testes direcionados, regressões, typecheck e build; gerar um PDF de exemplo com dados simulados.
   - Testes reais no Sandbox e ativação das funções ficarão pendentes até autorização explícita para deploy; nenhuma cobrança real será alterada.

## Segurança e limites
- Nenhuma migration destrutiva, cancelamento, exclusão ou alteração de cobrança real.
- Nenhuma publicação/deploy nesta etapa.
- Backup já criado antes das alterações.
