# Auditoria Financeiro — boleto PDF pelo WhatsApp e fim das cobranças indevidas

## Problemas encontrados

1. **Cobrança enviada a quem já pagou**: 21 mensagens de cobrança saíram depois da data de pagamento. A trava atual (`avaliarCobranca` em `_shared/cobranca-parcela.ts`) confia no status salvo no banco; se o webhook atrasar, o banco ainda diz "pendente" e a mensagem sai.
2. **Sem consulta ao vivo antes de enviar**: nem a cobrança automática diária (`asaas-collection-cron`) nem a manual (`send-collection-message`) consultam o Asaas no momento do envio.
3. **Só link, nunca PDF**: o cron envia apenas o texto com `invoice_url`; a manual nem envia link. Não existe envio do boleto em PDF.
4. **Fila não revalida**: mensagens já colocadas na fila do WhatsApp não são canceladas se o pagamento cair depois.
5. **Reconciliação a cada 1 hora** (`fin-reconciliar-status`), e ela só copia o status salvo — não pergunta ao Asaas.
6. **Envios simultâneos**: a cobrança manual não tem trava contra dois cliques/duas rotinas ao mesmo tempo.
7. Webhook está ativo (46 eventos em 7 dias, último hoje) e já ignora eventos repetidos — será mantido.

## Correções

### 1. Verificação obrigatória ao vivo (antes de qualquer envio)
- Nova etapa única no backend: busca a cobrança pelo ID no Asaas, atualiza o banco e só libera se estiver PENDENTE/VENCIDA, pertencer ao CPF do cliente e não houver parcela irmã paga.
- Se o Asaas não responder: **não envia** e registra "aguardando confirmação".
- Usada pelo cron, pelo envio manual e pela fila (revalida no momento de disparar; cancela se já pago).
- Trava por cobrança + dia contra envios simultâneos.

### 2. Boleto em PDF pelo WhatsApp
- Boleto: baixa o PDF oficial do Asaas (o mesmo usado em "2ª via") e envia como documento pela Z-API, com legenda contendo valor atualizado, vencimento e o link oficial `invoiceUrl` como alternativa.
- Vencido: usa valor atualizado informado pelo Asaas (multa/juros), sem alterar a cobrança.
- Pix/cartão: envia o link oficial (e Pix copia-e-cola quando houver), nunca PDF inexistente.
- PDF indisponível ou link fora do domínio oficial `asaas.com`: bloqueia e registra.

### 3. Baixa automática
- Webhook continua como principal.
- Reconciliação passa para **a cada 30 minutos**, consultando ao vivo no Asaas as cobranças pendentes/vencidas recentes; geral diária às 04h20 (já existe, será validada).
- Registra data do pagamento, confirmação, forma e ID da transação.

### 4. Painel
- Na linha da transação: "Sincronizar com Asaas", "Baixar boleto PDF", "Enviar boleto pelo WhatsApp" (mesma verificação), data da última sincronização.
- Histórico de envios por cobrança (enviado / bloqueado e motivo).
- Alerta na aba Inconsistências: webhook sem eventos há mais de 24h e cobranças enviadas após pagamento.

## Testes
Testes automáticos da regra de bloqueio (pendente, vencido, Pix recém-pago, boleto aguardando compensação, pago, parcelas mistas, cancelada, Asaas fora do ar, webhook duplicado, envio simultâneo). Envio real de PDF somente para um número controlado que você indicar — nenhum cliente recebe mensagem durante os testes. Nada será publicado sem sua autorização.

## Detalhes técnicos
- Novo `_shared/cobranca-envio.ts` (validação ao vivo via `asaasLer`, download via `asaasLerBinario`, envio `send-document/pdf` da Z-API com base64).
- Ajustes em `asaas-collection-cron`, `send-collection-message`, processador da `whatsapp_send_queue`, `fin-reconciliar-status` (live) e cron `*/30`.
- Migração aditiva: colunas `verificado_em`, `bloqueio_motivo`, `tipo_envio` em `asaas_collection_messages`, índice único (asaas_id, dia, tipo) para idempotência.
