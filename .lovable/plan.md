# Reestruturação Completa — Portal do Cliente

Refaço o módulo inteiro em duas áreas isoladas, unificando o menu (mantendo o item logo abaixo de "Dashboards" como principal e removendo o antigo `/comunicacao/portal`).

## 1. Unificação do menu (sidebar)

- Remover a entrada duplicada em "Comunicação → Portal" (`/comunicacao/portal`).
- Substituir o item atual "Portal do Cliente" (abaixo de Dashboards) por um **grupo colapsável** com submenus:
  - Visão Geral → `/portal-admin`
  - Clientes → `/portal-admin/clientes`
  - Processos Vinculados → `/portal-admin/processos`
  - Convites e Links → `/portal-admin/convites`
  - Atualizações Enviadas → `/portal-admin/atualizacoes`
  - Documentos → `/portal-admin/documentos`
  - Configurações → `/portal-admin/configuracoes`
  - Logs → `/portal-admin/logs`

`/admin/portal-cliente` e `/comunicacao/portal` passam a redirecionar para `/portal-admin`.

## 2. Área externa isolada `/portal-cliente/*`

Layout público SEM sidebar/topbar da intranet. Rotas:

- `/portal-cliente/login` — CPF + senha, mostrar/ocultar, lembrar, esqueci senha, suporte WhatsApp.
- `/portal-cliente/cadastro` — Nome, CPF, WhatsApp, senha, confirmação.
- `/portal-cliente/verificar` — código de 6 dígitos.
- `/portal-cliente/recuperar-senha` — fluxo por código WhatsApp.
- `/portal-cliente/inicio`, `/processos`, `/processos/:id`, `/documentos`, `/perfil` (área logada, layout acessível).

Rotas antigas `/portal/*` passam a redirecionar para `/portal-cliente/*` (mantém compatibilidade com convites já enviados).

## 3. Área administrativa (intranet)

Nova pasta `src/pages/portal-admin/` com uma página por submenu:

- **VisãoGeral**: KPIs (clientes, ativos, pendentes, convites abertos, atualizações 7d, WhatsApp falhas), link público destacado com **Copiar / Abrir / Enviar por WhatsApp / Gerar convite individual**.
- **Clientes**: tabela com Nome, CPF, WhatsApp, e-mail, status, nº processos, cadastrado em, último acesso, verificação WA, ações. Botão **+ Novo cliente**. Ações por linha: Visualizar, Editar, Gerar link, Enviar convite, Redefinir senha, Alterar WhatsApp, Vincular processo, Bloquear/Desbloquear, Excluir acesso, Ver histórico. Dialog de edição com todos os campos + preferências e observações. Update imediato via React Query.
- **ProcessosVinculados**: lista `portal_processos_vinculados` com busca, filtro por cliente, ações de vincular manual (busca no ADVBox), remover vínculo, corrigir vínculo.
- **Convites**: `portal_convites` com status (Não enviado, Enviado, Visualizado, Cadastro iniciado, Concluído, Expirado, Cancelado), reenviar, cancelar, copiar link com token.
- **Atualizações**: `portal_movimentacoes` com filtros por período/cliente, coluna WhatsApp enviado/falha, botão reenviar.
- **Documentos**: reaproveita dialog atual expandido em página inteira, com upload, vínculo a processo, autorizado sim/não, remover.
- **Configurações**: preferências globais (link base, texto padrão de convite, janela de bloqueio por tentativas).
- **Logs**: `portal_logs` com filtros por ação, cliente e data.

## 4. Backend (edge functions e migrations)

Migration única:

- `portal_convites`: adicionar `token uuid unique`, `status text`, `visualizado_at`, `iniciado_at`, `cancelado_at`, `expires_at` (se faltar). GRANTs + RLS admin-only.
- `portal_clientes`: adicionar `bloqueado boolean default false`, `bloqueado_motivo text`, `ultimo_acesso timestamptz`, `observacoes text`, `email text`. Trigger `updated_at`.
- `portal_verificacao_codigos`: adicionar índice em (cpf, finalidade, usado, expires_at) — já existe uso.
- Nova view `v_portal_clientes_admin` juntando cliente + contagem de processos + último log de acesso.

Edge functions (novas/atualizadas):

- `portal-admin-cliente` (POST/PATCH/DELETE) — CRUD admin usando service role: criar cliente (com auth user), editar, alterar WhatsApp (com re-verificação opcional), redefinir senha (gera senha temp + envia WhatsApp), bloquear/desbloquear, excluir.
- `portal-convite` (já existe) — expandir para gerar token, status e reenvio.
- `portal-vincular-processo` — busca ADVBox por CPF/ID/nome/WhatsApp e cria linha em `portal_processos_vinculados`.
- `portal-solicitar-codigo` / `portal-verificar-codigo` — já existem, ok.
- `portal-recuperar-senha` — envia código; `portal-redefinir-senha` — valida código e faz `auth.admin.updateUserById`.
- `portal-traduzir-movimentacao` — já existe; ajustar system prompt para o formato "O que aconteceu / O que significa / Cliente precisa / Escritório já cuida / Próximo passo".

## 5. Detalhes técnicos

- Layout externo em `src/pages/portal-cliente/PortalClienteLayout.tsx` (sem AppLayout).
- `ClientProtectedRoute` passa a usar `/portal-cliente/login` como fallback.
- `AccessibilityBar` reaproveitado.
- Sessões separadas: cliente autentica em Supabase Auth com metadata `is_client=true`; `ProtectedRoute` da intranet rejeita `is_client`, `ClientProtectedRoute` exige `is_client`.
- Tradução IA continua via Lovable AI Gateway (openai/gpt-5.5) na função `portal-traduzir-movimentacao`.
- Link público derivado de `window.location.origin` no admin (funciona no preview e em produção).

## 6. Escopo excluído (para não estourar)

- TTS (já existe) — mantido como está.
- Redesenho visual profundo da área externa — manter layout atual acessível, ajustando só onde a rota mudar.
- Upload de documento pelo cliente (foto) — botão fica visível mas usa fluxo já existente de mensagens/documentos; se faltar, entra como observação "em breve" em vez de meia-implementação.

## 7. Publicação

Ao final: `preview_ui--publish` conforme instrução do usuário.

---

Confirma que posso executar tudo isso de uma vez? Como é uma reestruturação grande, quero garantir antes de escrever ~15 arquivos e rodar migration + 4 edge functions novas.
