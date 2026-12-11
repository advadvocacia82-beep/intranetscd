# Architecture rules

- WhatsApp image downloads save original bytes as a local Blob with signature-validated image MIME and extension, avoiding remote Content-Disposition filenames and PDF conversion.

- Modelos normalizes split inline markers before extraction and filling; imported originals must upload successfully before template creation, and preview edits expire when the filling context changes, preventing missing archives and cross-client output.
- Modelos bundles the browser Word reader and ZIP inspector synchronously with its import flow, avoiding an on-demand reader chunk that can disappear after publication.

- App MCP uses the Supabase-stack SDK and caller-scoped OAuth/RLS; financial tools only create immutable expiring requests, and a separate browser-session-only master-admin decision claims each request atomically before invoking existing Asaas functions, preventing assistant self-approval and blind retries.

- Weekly ADVBox registration reports use original source creation dates in Fortaleza, all numeric customer/process relationships and deduplicated task IDs; admin-only data RPCs exclude private raw payloads, and per-week destination locks prevent duplicate manual sends.

- Birthday account routing is shared between UI and edge functions and enforced for birthdayLog sends server-side, so old clients cannot route greetings to a different account.

- Sentenças uses explicit ADVBox numeric client/process references, parent-scoped authorization for records and private files, immutable analysis versions, and atomic origin-keyed links to deadlines/tasks; this prevents identifier collisions, restricted-document leaks and duplicate integrations.

- Form date fields use a shared typed-date/calendar control and persist ISO dates, so both entry methods remain compatible with existing answers and integrations.

- Carnê/2ª via em Transações usam uma única janela `ParcelasCobrancaDialog`, que parte do payment_id e descobre o parcelamento pelo `installment` do Asaas — nunca por descrição ou nome do cliente, porque um cliente pode ter vários carnês.
- INSS Judicial usa tabelas próprias `inss_judicial_*` vinculadas a `advbox_clients` por `cliente_advbox_id` (nunca cria cliente); seções de abas ficam em JSONB no processo, porque são fichas 1:1 sem consulta cruzada.
- Documentos automáticos dos Formulários (procuração, hipossuficiência, contrato) usam texto fixo em `documentosKit.ts` com timbre próprio e são versionados em `form_documentos_gerados` (cada edição = nova linha), porque o histórico não pode ser sobrescrito e campos ausentes nunca são inventados.

- Cadastro de cliente no ADVBox pelos Formulários passa pela edge function `advbox-cadastrar-cliente`, que reconsulta o CPF antes de cada POST e registra tudo em `form_advbox_cadastros`, porque a API do ADVBox não permite editar nem desfazer cadastros.

- Tactiq integra pelo servidor MCP remoto via OAuth (DCR + PKCE) em `tactiq-oauth`/`tactiq-sync`, com uma conexão global do escritório guardada só no backend (`tactiq_connection`), porque o Tactiq não tem chave de API e a equipe inteira usa a mesma conta; reuniões vão para `tactiq_meetings` por upsert em `tactiq_id` e o texto original é protegido por trigger.
- Financial contracts use a single deterministic assignment function (manual override, explicit exclusion, normalized client/date fallback) and chronological contracted-value events for both screens; only contract/link tables are writable, preserving Transactions and month/year additivity.

- Pesquisa de Satisfação is a fixed public form saved to its own table via the `satisfacao-publica` function (service role, server-side validation); only admins read results, keeping the editable Avaliações forms untouched.
- NFS-e uses `fin_notas_fiscais` written only by the `asaas-invoices`/`asaas-webhook` functions, inserting a pending row (unique active note per payment) and checking Asaas by payment/externalReference before any retry, because Asaas has no idempotency key and duplicate fiscal notes cannot be undone. A payment whose Asaas invoice is in ERROR keeps that invoice: emission resends it (PUT + authorize) and only cancels it, confirmed CANCELED, before creating a new one; DPS series follow the national ranges (certificate A1: 00001–49999; CNPJ/password without certificate: 80000–89999) via `nfse-regras.ts`.
- A busca do WhatsApp também procura contatos sem conversa (agenda/conversas do celular via `zapi-contatos` e clientes ADVBox via `wa_buscar_clientes_advbox`); abrir confirma o número com phone-exists e reaproveita a conversa do mesmo número com/sem nono dígito, gravando os mesmos campos do webhook para a resposta do cliente não duplicar a conversa — e nunca envia mensagem sozinho.
- Anexos do chat dos Agentes de IA são lidos no servidor por `ia-ler-anexo` (mesmo extrator do docai: GPT/OpenAI faz OCR só das páginas sem texto, em blocos de 8, e transcreve áudio/vídeo); o texto extraído vai ao agente (Claude ou outro) como bloco [Anexo] e fica no histórico, e o arquivo não é guardado; arquivos até 300 MB são divididos no navegador (`anexoGrande.ts`: PDF em partes de 16 páginas com numeração original, áudio/vídeo em trechos WAV de 10 min, imagem reduzida, Office sem mídias) porque cada chamada da função aceita ~28 MB.
- Painel/avisos/IA de Tarefas usam uma só regra (`_shared/tarefas-painel-core.ts`) na tela e nas funções; a conclusão é registrada por gatilho em `advbox_tarefas_cache` (`concluida_em`, `tarefas_status_historico` — a `tarefas_historico` antiga é outra tabela, usada pelo histórico manual), que só muda quando a sincronização COMPLETA marca a tarefa, então coleta parcial nunca gera conclusão falsa. `tarefas-avisos` roda a cada 15 min, decide o horário em Fortaleza, pula fim de semana/feriado e grava cada aviso com chave única em `notificacoes_tarefas` antes de enviar (nunca duplica); começa desligado e em modo teste. A análise da IA (OpenAI via `docai/ai`) fica em `analises_ia`, uma por pessoa/equipe por dia.
