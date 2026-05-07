# Fila Anti-Bloqueio para Envios de WhatsApp

## Problema
Hoje as rotinas de cobrança (Asaas), aniversários, lembretes INSS, alertas de tarefas/prazos e relatórios semanais disparam mensagens em loop, uma logo após a outra, no mesmo número Z-API. Esse padrão é exatamente o que a Meta usa para detectar disparo em massa e bloquear o WhatsApp.

## Solução: fila central `whatsapp_send_queue`
Criar uma única fila de saída por onde **todas** as mensagens automáticas em lote passam. Um worker (cron a cada 1 minuto) libera 1 mensagem por vez, respeitando intervalo mínimo de 5 minutos entre envios.

### 1. Tabela `whatsapp_send_queue`
Campos principais:
- `phone`, `message`, `message_type` (text/image/document/video), `media_url`, `file_name`, `caption`
- `category` (cobranca_asaas, aniversario, inss, tarefa, prazo, relatorio, manual_bulk, ...)
- `priority` (1 alta — 9 baixa)
- `scheduled_at` (quando pode ser enviado, default `now()`)
- `status` (pending / sent / failed / cancelled)
- `attempts`, `last_error`
- `template_variants` (jsonb opcional com variações já calculadas)
- `origin_table`, `origin_id`, `dedupe_key` (UNIQUE parcial p/ idempotência: ex. `aniversario:cliente_x:2026-05-07`)
- `created_by`, `sent_at`

RLS: leitura/admin para usuários financeiros e admins; insert via Service Role (edge functions).

### 2. Edge function `whatsapp-queue-worker` (cron 1 min)
Lógica:
1. Lê `whatsapp_settings.last_sent_at` (nova chave em `whatsapp_settings` ou tabela `whatsapp_send_state`).
2. Se `now() - last_sent_at < 5 min`, retorna sem enviar.
3. Seleciona **1** item `pending` com `scheduled_at <= now()`, `ORDER BY priority, scheduled_at` (FOR UPDATE SKIP LOCKED).
4. Aplica **variação de texto** (ver item 4) caso a categoria permita.
5. Chama Z-API `send-text/send-image/send-document` igual ao `zapi-send-message`.
6. Marca `sent` (ou `failed` + reagenda em +15 min se attempts < 3).
7. Atualiza `last_sent_at = now()`.

Configurável por `whatsapp_send_settings` (linha única):
- `min_interval_seconds` (default 300)
- `jitter_seconds` (default 0–120, soma aleatória ao próximo envio)
- `quiet_hours_start/end` (ex.: 21:00–08:00 não envia)
- `daily_cap` (corte de segurança por dia, ex.: 200)
- `enabled` (kill switch)

### 3. Cron Postgres
`pg_cron` invoca `whatsapp-queue-worker` a cada 1 minuto via `pg_net`. Como o worker manda no máximo 1 mensagem por execução, a cadência efetiva fica em ≥5 min.

### 4. Variação automática de texto
Helper `varyMessage(text, category)` na função:
- Embaralha entre 3–5 saudações equivalentes ("Olá", "Oi", "Bom dia/tarde/noite conforme hora", "Prezado(a)", ...).
- Alterna emojis equivalentes (📌/🔔/⚠️ etc.) e remove/insere quebras extras.
- Pequenas variações de fechamento ("Qualquer dúvida, estamos à disposição.", "Conte com a gente para qualquer dúvida.", ...).
- Mantém dados imutáveis (nome, valor, vencimento, link, PIX).
- Determinístico por hash do `dedupe_key` para que reenvios da mesma mensagem não fiquem mudando aleatoriamente.

### 5. Refatorar produtores para enfileirar (não enviar direto)
Trocar a chamada direta ao Z-API por `INSERT INTO whatsapp_send_queue` em:
- `asaas-collection-cron` (cobrança boleto/PIX, lembretes D-/D+).
- `send-collection-message` (cobranças manuais em lote — envio único do usuário continua imediato; lote vai pra fila).
- `send-birthday-greetings` (aniversariantes do dia).
- `send-inss-reminder` (lembretes semanais INSS).
- Cron de tarefas/prazos/relatórios semanais que usam `@all` e listas de colaboradores.
- Qualquer "enviar para todos" do `/whatsapp` (broadcast manual).

Mensagens **1-a-1 do atendimento humano** no `/whatsapp` continuam saindo na hora pelo `zapi-send-message` (não passam pela fila — não é disparo em massa).

### 6. UI mínima de monitoramento
Em `/whatsapp` → nova aba **Fila de Envios**:
- Lista pendentes/enviados/falhos com filtro por categoria.
- Botões: pausar fila, retomar, cancelar item, reagendar.
- Mostra próximo horário previsto e contador diário.

## Detalhes técnicos
- Idempotência: `dedupe_key` com `UNIQUE` parcial em `status <> 'cancelled'` evita duplicar enfileiramento.
- Concorrência: `SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1` no worker.
- Kill switch: `whatsapp_send_settings.enabled = false` pausa tudo sem perder fila.
- Logs: cada envio bem-sucedido continua sendo gravado em `whatsapp_messages` / `collection_logs` / `birthday_greetings_log` conforme categoria, para não quebrar dashboards existentes.
- Horário comercial e cap diário protegem mesmo se alguém enfileirar 5.000 itens de uma vez.

## Resultado esperado
- Nenhum lote dispara mais de 1 mensagem a cada 5 min (configurável).
- Texto varia o suficiente para fugir de detecção de duplicidade.
- Janela de silêncio noturna + cap diário como rede de segurança.
- Visibilidade total da fila no painel `/whatsapp`.
