# Módulo Notas Fiscais (NFS-e) via Asaas

## O que já existe e será reaproveitado
- **Acesso ao Asaas**: o mesmo cliente compartilhado das cobranças (chave já guardada, fila e espera automática quando o Asaas limita pedidos). Nada nas cobranças muda.
- **Receptor de avisos do Asaas** (`asaas-webhook`): já valida o token e registra eventos. Será estendido só para reconhecer eventos `INVOICE_*`; os eventos de pagamento continuam iguais.
- **Cobranças salvas** (`asaas_charges`): usadas para escolher a cobrança à qual a nota será vinculada.
- **Permissões financeiras** já existentes (Visualizador / Operador / Gestor) e a proteção de rota do Financeiro.

## O que será criado
1. **Menu Financeiro → Notas Fiscais** (também nos controles de módulos do admin)
   - Lista com filtros: período, status, cliente, vinculada/avulsa.
   - Detalhe da nota: status, número, erros do Asaas, links para PDF e XML, histórico.
   - Botão "Atualizar status" (consulta a nota no Asaas).
   - **Emitir nota**: vinculada a uma cobrança existente ou avulsa (cliente, valor, descrição do serviço, data, código de serviço municipal / Portal Nacional, alíquotas e retenções).
   - Cancelar nota (com confirmação).
2. **Configuração fiscal (só administrador/gestor financeiro)**
   - Lê os dados atuais em `GET /v3/fiscalInfo` e permite salvar (`POST /v3/fiscalInfo`).
   - Lista serviços municipais disponíveis para escolher o código.
   - **Portal Nacional da NFS-e**: CNPJ e senha do contribuinte enviados direto ao Asaas; a senha nunca é guardada na intranet nem exibida de volta.
   - **Emissão automática**: desligada por padrão. Quando ligada, emite ao confirmar o pagamento, usando um modelo padrão (serviço, descrição, impostos) definido pelo admin.
3. **Proteção contra duplicidade**
   - Uma única nota ativa por cobrança (regra no banco), registro "pendente" criado antes de chamar o Asaas e consulta ao Asaas por cobrança antes de qualquer nova tentativa.
4. **Histórico e erros**
   - Toda operação (emitir, consultar, cancelar, aviso recebido, erro) fica registrada e visível no detalhe.

## Confirmações antes de usar de verdade
- Nenhuma nota real será emitida nos testes; a emissão real fica para você fazer.
- Os eventos de nota precisam estar ligados no aviso (webhook) do Asaas; vou verificar e, se faltar, peço sua autorização antes de alterar a configuração do Asaas.
- Nada será publicado sem sua autorização.

## Detalhes técnicos
- Tabelas novas (aditivas, com RLS financeiro): `fin_notas_fiscais` (asaas_invoice_id único, payment_id com índice único parcial para notas não canceladas, status, valores, pdf/xml urls, payload, erro), `fin_notas_fiscais_eventos` (histórico append-only), `fin_notas_config` (auto-emissão e modelo padrão).
- Edge functions novas: `asaas-fiscal-info` (GET/POST fiscalInfo, municipalServices), `asaas-invoices` (criar, listar, consultar, cancelar, `POST /invoices/{id}/authorize` quando aplicável), todas via `_shared/asaas-client.ts`, validação Zod e checagem de papel financeiro.
- `asaas-webhook`: ramo `INVOICE_CREATED/UPDATED/SYNCHRONIZED/AUTHORIZED/PROCESSING_CANCELLATION/CANCELED/CANCELLATION_DENIED/ERROR`, idempotente por id do evento; em `PAYMENT_CONFIRMED/RECEIVED`, se auto-emissão ligada, chama a emissão com a guarda de duplicidade.
- Varredura agendada diária consulta notas em processamento para não depender só do webhook.
- Testes unitários: regra de duplicidade e decisão de auto-emissão.
