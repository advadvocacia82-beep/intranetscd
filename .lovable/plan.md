
# Portal do Cliente — Plano de Implementação

Módulo grande e sensível (auth, LGPD, dados de terceiros). Vou entregar em **4 fases** para evitar um deploy monolítico arriscado. Confirme o plano e eu executo tudo em sequência.

## Fase 1 — Fundação (backend + auth WhatsApp)

**Banco (migração única):**
- `portal_clientes` — user_id, nome, cpf (unique), whatsapp, advbox_client_id, status (pendente/ativo/bloqueado), last_login_at, ip_ultimo_acesso
- `portal_verificacao_codigos` — cpf, whatsapp, code_hash (bcrypt), expires_at, tentativas, usado, ip
- `portal_processos_vinculados` — portal_cliente_id, advbox_process_id (unique), advbox_client_id, dados JSON
- `portal_movimentacoes` — advbox_movement_id (unique), advbox_process_id, texto_original, texto_traduzido, precisa_acao, proximo_passo, enviada_whatsapp, status_whatsapp
- `portal_documentos` — portal_cliente_id, advbox_process_id, nome, url, origem (cliente/escritorio), autorizado
- `portal_convites` — cpf, whatsapp, nome, status (nao_enviado/enviado/iniciado/concluido/bloqueado), token
- `portal_notif_prefs` — portal_cliente_id, receber_todas, so_importantes, audiencias, documentos, pagamento
- `portal_duvidas` — portal_cliente_id, advbox_process_id, texto, respondida
- `portal_logs` — portal_cliente_id, acao, detalhes, ip, ua

Todas com RLS: cliente vê só suas linhas (via `auth.uid()` → `portal_clientes.user_id`); admin/aprovado escritório vê tudo. GRANTs completos.

**Edge Functions:**
- `portal-solicitar-codigo` — valida CPF/WA, gera código 6 dígitos, hasheia, envia via Z-API (rate limit + bloqueio)
- `portal-verificar-codigo` — confere hash, cria user Supabase, cria `portal_clientes`, vincula processos por CPF via ADVBox
- `portal-recuperar-senha` — mesmo fluxo de código via WA
- `portal-sync-processos` — puxa ADVBox por `advbox_client_id`, upsert em `portal_processos_vinculados` e `portal_movimentacoes`
- `portal-traduzir-movimentacao` — chama Lovable AI (openai/gpt-5.5) com prompt "Tradutor Jurídico"; salva texto simplificado
- `portal-enviar-atualizacao-wa` — envia mensagem traduzida via Z-API + registra status
- `portal-convite` — dispara mensagem de convite pelo WA
- Cron horário: `portal-sync-all` (sync + traduz + notifica novas movimentações)

## Fase 2 — Portal externo (cliente)

Rota `/portal` isolada (sem sidebar da intranet). Design **acessível**: fonte grande (18-20px base), botões grandes, alto contraste, mobile-first.

- `/portal/cadastro` — nome, CPF, WA, senha → envia código WA → confirma
- `/portal/login` — CPF + senha
- `/portal/recuperar` — CPF → código WA → nova senha
- `/portal` (home) — saudação, cards (processos, novidades, audiências, documentos), lista de processos
- `/portal/processo/:id` — situação atual, o que aconteceu, o que acontece agora, precisa fazer algo, linha do tempo
- `/portal/documentos` — listar/baixar/enviar (câmera mobile)
- `/portal/comunicacao` — 3 botões grandes (Falar / Enviar documento / Enviar dúvida)
- `/portal/notificacoes` — preferências
- `/portal/perfil` — alterar senha, sair, encerrar sessões

Botão **"Ouvir explicação"** em cada movimentação usando Lovable AI TTS (`openai/gpt-4o-mini-tts`).

## Fase 3 — Menu admin na intranet

Novo grupo **"Portal do Cliente"** na sidebar (independente, não dentro de Comunicação), `adminOnly: true`:

- `/admin/portal-cliente` — Visão geral (KPIs)
- `/admin/portal-cliente/clientes` — lista com último acesso, ações (bloquear, redefinir senha, alterar WA, ver processos)
- `/admin/portal-cliente/processos` — vinculações; vincular manualmente
- `/admin/portal-cliente/convites` — enviar convite WA, copiar link, status
- `/admin/portal-cliente/atualizacoes` — mensagens enviadas + status de entrega
- `/admin/portal-cliente/configuracoes` — agente tradutor, templates, cron
- `/admin/portal-cliente/logs` — auditoria completa

## Fase 4 — Segurança, LGPD, polish

- Termo de acesso + política privacidade no cadastro (checkbox obrigatório)
- Rate limiting nas edges de código (5 tentativas / bloqueio 30min)
- Registro de IP/UA em todos os logs
- Isolamento RLS testado (cliente A não vê nada do B)
- Mensagens de erro amigáveis padronizadas
- Ícone "Ouvir" em toda explicação (TTS)

## Detalhes técnicos

- **Auth clientes**: Supabase Auth com email sintético `cpf@portal.local` (senha real). Roles: nova `cliente_portal` no `user_roles`.
- **Envio WA**: usa Z-API já configurado (`ZAPI_INSTANCE_ID`, `ZAPI_TOKEN`, `ZAPI_CLIENT_TOKEN`). Sem novos segredos.
- **IA**: Lovable AI Gateway, modelo `openai/gpt-5.5` para tradução, `openai/gpt-4o-mini-tts` para áudio. Sem custo extra de setup.
- **ADVBox**: reutiliza `ADVBOX_API_TOKEN` existente + endpoint `advbox_clients` já sincronizado.
- Rotas `/portal/*` ficam **fora** do `ProtectedRoute` intranet — usam `ClientPortalRoute` próprio (já existe embrião em `ClientProtectedRoute.tsx`, será estendido para checar `portal_clientes.status='ativo'`).

## Confirmações antes de executar

1. **Ok começar pela Fase 1 (migração + edges + cadastro por WA)** e ir liberando as próximas em sequência?
2. **CPF do cliente** deve virar chave única global (bloqueia cadastro duplicado). Confirma?
3. **Vinculação processos**: se não achar CPF no ADVBox, deixo o cadastro ativo mas mostrando "nenhum processo encontrado, contate o escritório" — ok?
4. **TTS** é pago por request (Lovable AI credits) — pode ativar ou prefere só na Fase 4 opcional?
