# Architecture rules

- Carnê/2ª via em Transações usam uma única janela `ParcelasCobrancaDialog`, que parte do payment_id e descobre o parcelamento pelo `installment` do Asaas — nunca por descrição ou nome do cliente, porque um cliente pode ter vários carnês.
- INSS Judicial usa tabelas próprias `inss_judicial_*` vinculadas a `advbox_clients` por `cliente_advbox_id` (nunca cria cliente); seções de abas ficam em JSONB no processo, porque são fichas 1:1 sem consulta cruzada.
