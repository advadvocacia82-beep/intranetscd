# Architecture rules

- Carnê/2ª via em Transações usam uma única janela `ParcelasCobrancaDialog`, que parte do payment_id e descobre o parcelamento pelo `installment` do Asaas — nunca por descrição ou nome do cliente, porque um cliente pode ter vários carnês.
