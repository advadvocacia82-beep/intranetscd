# Cobranças Asaas confiáveis — boleto e Pix em Financeiro > Transações

Objetivo: nunca exibir/imprimir um boleto ou Pix que não exista de verdade no Asaas, e nunca cobrar de novo uma parcela já paga.

## O que foi verificado agora na base

- 809 cobranças registradas; 35 estão em estado inválido (excluída, estornada, chargeback, reprovada) e hoje continuam aparecendo como cobrança normal na tela.
- 285 cobranças nunca foram revalidadas junto ao Asaas depois de gravadas — são exatamente as candidatas a "boleto que o banco não reconhece".
- Nenhuma cobrança está sem link salvo, e no momento nenhum lançamento pago no Asaas está pendente na Intranet (o problema histórico existe, mas a base atual está limpa nesse ponto).
- Na criação da cobrança o sistema já espera a resposta do Asaas, mas se a gravação no banco falhar ele ainda devolve sucesso ao usuário — ponto a corrigir.
- O webhook já é idempotente por evento; falta registrar as inconsistências e o histórico de mudança de status.

## Fase 1 — Criação de cobrança à prova de falha

- Só liberar o boleto/Pix ao usuário depois de: resposta real do Asaas + ID válido + gravação confirmada no banco.
- Se faltar ID, der timeout ou a gravação falhar, devolver estado `FALHA_NA_GERACAO`, com mensagem clara, e bloquear impressão e envio.
- Chave de idempotência por parcela na criação, com retry seguro que nunca gera cobrança duplicada.
- Trava antes de qualquer nova cobrança: parcela paga → não gera; cobrança pendente válida → reutiliza; cobrança cancelada/expirada/inválida → só então regenera, vinculando à mesma parcela e cancelando a antiga.
- Gravar sempre: ID, status, vencimento, valor, linha digitável, código de barras, URL do boleto, QR Code e Pix Copia e Cola.

## Fase 2 — Impressão e 2ª via sempre validadas

- Um único caminho de impressão para primeira via, 2ª via, cobrança nova, antiga válida, vencida, Pix e boleto.
- Antes de abrir/imprimir, consultar a cobrança pelo ID no Asaas e validar: existe, está ativa, é pagável, boleto registrado, Pix válido, vencimento e valor conferem, e pertence ao cliente/parcela correta.
- Cobrança inexistente, cancelada, expirada ou divergente: não imprimir dados antigos — mostrar o motivo e oferecer "Regenerar cobrança".

## Fase 3 — Auditoria e reconciliação de toda a base

- Rotina de auditoria inicial que percorre todas as cobranças e compara status interno x status real (Pago, Pendente, Vencido, Cancelado, Expirado, Falha, Estornado).
- Pagamento confirmado no Asaas: baixa imediata registrando data do pagamento, valor pago, ID da transação, ID da cobrança, forma de pagamento, data de compensação, origem da atualização e histórico.
- Rotina automática periódica revalidando pendentes, e também pagas internamente que não estão pagas no Asaas (registra inconsistência para análise, sem apagar nada).
- Relatório exportável com cliente, CPF, contrato, parcela, vencimento, valor, ID interno, ID no Asaas, status no sistema, status no Asaas, data de pagamento, divergência e correção aplicada.

## Fase 4 — Tela de Inconsistências e status visuais

- Filtro/seção "Inconsistências financeiras": sem ID no gateway, cobrança inexistente, boleto inválido, Pix inválido, duplicada, parcela paga aparecendo como pendente, pagamento sem baixa, valor divergente, cobrança na parcela errada.
- Em Transações, badges: PAGO, PENDENTE, VENCIDO, CANCELADO, EXPIRADO, FALHA NA GERAÇÃO, EM RECONCILIAÇÃO.
- Botões por linha: "Corrigir / Regenerar cobrança" (nos casos de falha) e "Sincronizar com gateway" (consulta manual).

## Fase 5 — Logs e testes

- Log técnico de cada etapa: criação, resposta do gateway, ID recebido, boleto, Pix, mudança de status, webhook, reconciliação, cancelamento, regeneração e erro de API — sem dados sensíveis completos.
- Testes: nova cobrança, impressão da 1ª via, 2ª via, tentativa de duplicidade, cobrança vencida, cobrança cancelada, API indisponível, webhook duplicado, pagamento sem webhook e reconciliação automática. Pagamento real de boleto/Pix e compensação bancária só podem ser conferidos por você, em ambiente real — vou preparar o teste e reportar o resultado do restante.

## Detalhes técnicos

- Backend: refatorar `asaas-create-charge` (confirmação + idempotência + trava de parcela), criar `asaas-validar-cobranca` (consulta ao vivo por ID usada por impressão/2ª via), `fin-auditoria-cobrancas` (varredura + relatório) e reforçar `asaas-webhook`/`fin-reconciliar-status`.
- Banco: novas colunas em `asaas_charges` (linha digitável, Pix copia e cola, estado de geração, motivo da falha, chave de idempotência, cobrança substituída), tabela de histórico de status e tabela/view de inconsistências, com GRANT e RLS no padrão da casa.
- Frontend: um único helper de cobrança substituindo `asaas-segunda-via.ts`, novos badges e ações em `LancamentoRowActions`/`AsaasChargeActions`, e nova aba de inconsistências dentro do módulo Financeiro.
- Nada muda em filtros, edição, exclusão, sincronização ADVBox ou nos demais módulos.
