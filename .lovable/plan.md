## Objetivo
Eliminar chamadas repetidas ao Asaas, manter a tela funcional com cache local e separar a impressão em dois fluxos: parcela do mês atual e carnê completo, sem gerar novas cobranças.

## Diagnóstico encontrado
- A tela de lançamentos já lê a cobrança local pelo banco via `useAsaasCharge`; não há polling automático ali.
- O maior ponto de risco atual está no sync manual e no fluxo de impressão:
  - `asaas-sync-charges` ainda permite sync por lista de IDs sem bloquear explicitamente itens com `last_sync_at < 15 min` quando o botão é clicado na linha.
  - `AsaasChargeActions` hoje imprime carnê completo buscando o `installmentId` e chamando a função de PDF do carnê; ainda não há separação entre “parcela do mês” e “carnê completo”.
  - `asaas-bank-slip-pdf` ainda pode consultar o Asaas quando não encontra `bank_slip_url` local.
- A tela `CobrancasAsaas` usa listagem local, mas o botão “Atualizar” ainda dispara um sync amplo do período.
- Não encontrei polling curto, `refetchInterval` ou loop de `useEffect` do Asaas na tela de lançamentos.

## O que vou implementar

### 1) Blindagem anti-429 no backend
- Adicionar um bloqueio temporário de sync após 429 por 15 minutos.
- Fazer `asaas-sync-charges` respeitar isso antes de chamar o Asaas.
- Em sync por `payment_ids`, também pular:
  - cobranças com `last_sync_at < 15 min`
  - status finais (`RECEIVED`, `CONFIRMED`, `REFUNDED`, `DELETED`, etc.)
- Manter fila serial, mas reduzir para no máximo 1 requisição por segundo no cliente compartilhado do Asaas.
- Retornar resposta amigável com `rate_limited/fallback` sem quebrar a UI.

### 2) Priorizar 100% o cache local
- Fazer a UI sempre ler os dados de `asaas_charges` primeiro.
- Evitar consulta ao Asaas ao abrir tela, linha ou menu de cobrança.
- Salvar/normalizar no banco os campos pedidos para reuso:
  - `asaas_payment_id`
  - `invoice_url`
  - `bank_slip_url`
  - `pdf_storage_path`
  - `due_date`
  - `status`
  - `last_sync_at`
  - `payment_date`
  - número da parcela / total de parcelas
- Se algum campo de parcela ainda não existir, criar via migration.

### 3) Impressão separada do carnê
- Substituir o menu atual de carnê por dois botões/ações:
  1. **Imprimir parcela do mês atual**
     - localizar a parcela cujo `data_vencimento` cai no mês atual
     - usar PDF já salvo / caminho local / link salvo
     - só consultar o Asaas como último fallback permitido
     - se não houver parcela no mês atual, mostrar aviso amigável
  2. **Imprimir carnê completo**
     - montar o carnê com todas as parcelas ligadas ao lançamento pai
     - reaproveitar PDFs individuais já cacheados
     - quando necessário, gerar o PDF consolidado uma vez e salvar no storage para reuso
- Não criar nova cobrança em nenhum fluxo de impressão.

### 4) Reuso real de PDFs
- Ajustar `asaas-bank-slip-pdf` e `asaas-installment-booklet` para primeiro usar:
  - `pdf_storage_path` salvo no banco
  - arquivo já existente no storage
- Atualizar o banco sempre que um PDF for persistido.
- Quando houver 429, servir PDF antigo/cacheado se existir; caso não exista, mostrar mensagem amigável sem estourar erro bruto.

### 5) Ajustes na interface financeira
- Atualizar `AsaasChargeActions` para refletir os novos dois botões do carnê.
- Desabilitar ações repetidas enquanto houver impressão/sync em andamento.
- Melhorar o feedback visual do estado de cache/fallback.
- Garantir que “Atualizar status Asaas” atue só sobre cobranças elegíveis.

## Arquivos previstos
- `src/components/financeiro/AsaasChargeActions.tsx`
- `src/hooks/useAsaasCharge.ts`
- `src/lib/asaas-pdf.ts`
- `supabase/functions/_shared/asaas-client.ts`
- `supabase/functions/asaas-sync-charges/index.ts`
- `supabase/functions/asaas-bank-slip-pdf/index.ts`
- `supabase/functions/asaas-installment-booklet/index.ts`
- migration para complementar o schema de cache/parcela, se necessário

## Detalhes técnicos
- Regra de frescor: `last_sync_at < 15 min` => não consultar Asaas.
- Status finais nunca entram em re-sync manual simples.
- Lock pós-429: backend entra em modo de contenção por 15 min e responde com fallback local.
- Impressão do carnê completo será feita a partir das parcelas internas ligadas ao `parent_lancamento_id`, não por nova geração de cobrança.
- A UI continuará funcionando mesmo sem resposta nova do Asaas, usando somente banco + storage.

## Validação
- Verificar que abrir `/financeiro/lancamentos` não dispara chamadas extras ao Asaas.
- Confirmar que o botão de atualizar não reconsulta itens frescos/finais.
- Testar “Imprimir parcela do mês atual” com e sem parcela vigente.
- Testar “Imprimir carnê completo” reaproveitando PDFs já existentes.
- Confirmar que, sob 429, a interface mostra aviso amigável e mantém dados salvos.