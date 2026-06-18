## Plano — Cliente obrigatório no Painel ADVBOX

### Escopo protegido
- Alterar somente a resolução/exibição de Cliente/Contraparte usada pelo Painel ADVBOX e suas tabelas.
- Não alterar Financeiro Principal, menus antigos, RPV, Precatório, Cobranças Asaas antigas ou cálculos/KPIs.
- Não criar tabelas, cache financeiro paralelo ou lógica financeira nova.

### Diagnóstico confirmado
- A base `fin_view_unificada` possui 85 lançamentos no período de junho/2026 e 55 estão sem `cliente_nome` direto.
- Vários desses registros têm IDs úteis, especialmente `advbox_customer_id`, `processo_id`, `advbox_transaction_id` e, em alguns casos, cobrança Asaas.
- O helper atual ainda permite fallback visual proibido (`—`, `Pendente de vinculação`, `Sem vínculo`) e a aba Transações ainda imprime `r.cliente_nome || "—"`.

### Implementação proposta
1. **Criar helper único `resolveNomeExibicaoLancamento()`**
   - Centralizar em `src/lib/customer-name.ts`.
   - Substituir o fallback proibido por uma última contraparte válida de negócio, nunca vazia.
   - Retornar `{ name, source }` para auditoria.

2. **Ampliar a ordem de busca real**
   - Campos do próprio lançamento: `cliente`, `cliente_nome`, `clienteName`, `nome_cliente`, `customer_name`, `person_name`, `pagador_nome`, `responsavel_nome`, `contraparte`.
   - Financeiro Principal: usar o próprio `cliente_nome` vindo da mesma `fin_view_unificada` quando existir.
   - Asaas: `asaas_customer_id` e `asaas_charge_id` via mapas de `asaas_customers` e `asaas_charges`.
   - ADVBOX: resolver por `cliente_advbox_id` e também por `advbox_customer_id` (hoje vários registros têm esse campo, mas o Painel não usa).
   - Processos ADVBOX: resolver por `lawsuit_advbox_id` e também por `processo_id` quando ele for um ID numérico de processo ADVBOX.
   - Processos locais: resolver `processo_id` UUID na tabela `processos` quando aplicável.
   - Responsável/contraparte: `funcionario_nome`, `responsavel_nome`, fornecedor/conta/centro/categoria/descrição quando for despesa interna.

3. **Expandir `useCustomerNameMaps()`**
   - Incluir mapas adicionais necessários:
     - `advbox_customer_id` → `advbox_clients.name`.
     - `processo_id` numérico → `advbox_lawsuits.customer_name` / `name` / `responsible_name`.
     - `processo_id` UUID → `processos.cliente_nome`.
     - `asaas_charges.asaas_customer_id` → `asaas_customers.name` como fallback.
   - Manter React Query com `staleTime` e sem `refetchOnWindowFocus`.

4. **Aplicar o helper nas tabelas do Painel ADVBOX**
   - Dashboard: coluna `Cliente / Contraparte` passa a usar somente `resolveNomeExibicaoLancamento()`.
   - Novo lançamento: a listagem usa a mesma tabela/helper.
   - Transações: substituir `r.cliente_nome || "—"` pelo nome resolvido.
   - Busca textual passa a indexar o nome resolvido.

5. **Auditoria temporária obrigatória**
   - Ajustar o diagnóstico para mostrar:
     - Total de lançamentos.
     - Nome no lançamento.
     - Financeiro Principal.
     - Local/processo.
     - Asaas.
     - ADVBOX cliente.
     - ADVBOX processo.
     - Cobrança.
     - Responsável/contraparte.
     - Sem nome.
   - A meta visual será `Sem nome: 0`.
   - Remover o rótulo “Sem vínculo”.

6. **Remover textos proibidos da coluna Cliente**
   - Não exibir `—`, `NULL`, vazio, `Cliente não identificado`, `Sem cliente`, `Sem vínculo` ou `Não encontrado` na coluna Cliente/Contraparte do Painel ADVBOX.
   - Datas, descrições e boleto/pix podem continuar usando traço quando não forem a coluna Cliente, pois o pedido é específico da coluna Cliente.

### Validação
- Consultar a base novamente para confirmar que os 55 lançamentos sem `cliente_nome` direto passam a ter fonte alternativa disponível.
- Verificar por busca no código que o Painel ADVBOX não contém mais fallback proibido na coluna Cliente.
- Resultado esperado na auditoria: `Sem nome: 0` nas tabelas do Painel ADVBOX.