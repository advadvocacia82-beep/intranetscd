# Portal do Cliente — Sync automático + Redesign

O portal já possui `portal-sync-processos` funcional (busca por CPF, importa lawsuits + movements, deduplica, valida CNJ de 20 dígitos, upsert em `portal_processos_vinculados` e `portal_movimentacoes`). Vou reforçar os **gatilhos** de execução, o **feedback visual** e refazer o **design** do portal e documentos.

---

## 1. Sincronização automática pós-cadastro

Onde disparar `portal-sync-processos` com service key (via `x-internal-key`):

- **portal-admin-cliente**: ao criar/reaproveitar cliente, disparar sync em background (fire-and-forget) logo após atualizar `advbox_client_id`.
- **portal-verificar-codigo** (fluxo self-signup): ao concluir verificação de CPF, disparar sync.
- **Primeiro login do cliente**: hook no `PortalHome` chama edge se `ultima_sincronizacao_advbox` for null ou > 6h.
- **Cron a cada 6h**: já existe `portal-cron-sync` horário → ajustar cadência ou manter (aceitável).
- **Botão "Atualizar processos"** já existente permanece.

## 2. Estado visual da sincronização

**Portal (cliente):** no topo de `PortalProcessos`:

- Se `status_sincronizacao === 'pending'` ou primeira execução → banner "Sincronizando seus processos…" com spinner.
- Se `nao_encontrado`/`duplicado` E `ultima_sincronizacao_advbox` recente (< 2 min) → mostrar o mesmo banner de sincronização (não dizer que não há processos ainda).
- Após 2 min sem resultado → "Estamos verificando seus processos no sistema do escritório."
- Rodapé: "Última atualização: <data/hora>" + botão "Atualizar agora".

**Admin (`portal-admin/Clientes.tsx`):** nova coluna/painel com CPF, `processos_encontrados` (via join count), última sync, status colorido, erro (se houver), botão "Sincronizar".

## 3. Redesign do Portal do Cliente

Manter estilo mobile-first já existente, mas mais **compacto e premium**:

- Reduzir tamanhos de título (h1 `text-xl`, não `text-3xl`).
- Cards de home com ícone circular menor, título curto, descrição 1 linha.
- Reordenar home: **Meus Processos → Atualizações → Documentos → Mensagens → Meu Perfil → Alterar Senha**.
- FAB do chat com `bottom: env(safe-area-inset-bottom) + 16px`, não sobrepor navegação.
- Header fixo mais fino (48px).
- Espaçamento consistente (`gap-3`, `p-4`).
- Ícones padronizados via lucide (já em uso).

Arquivos: `PortalLayout.tsx`, `PortalHome.tsx`, `PortalProcessos.tsx`, `PortalDocumentos.tsx`, `PortalPerfil.tsx`, `PortalMensagens.tsx`, `ChatFab.tsx`.

## 4. Área de Documentos

**Admin (`portal-admin/DocumentosAdmin.tsx`):**

- Novo dialog de upload com: cliente (search), processo vinculado (dropdown filtrado pelo cliente), título, categoria (select: Petição/Comprovante/Contrato/Decisão/Outros), descrição, arquivo, toggle "Autorizado para o cliente ver".
- Tabela: cliente, título, processo, categoria, data, tamanho, badge autorizado/oculto, ações (toggle visibilidade, substituir versão, excluir).
- Registrar em `portal_logs` cada ação (upload/toggle/delete/replace).

**Cliente (`PortalDocumentos.tsx`):**

- Cards compactos com título, processo, categoria (badge), data, tamanho, botões Visualizar (signed URL) e Baixar.
- Filtros: processo (select), categoria (chips), período (mês/tudo).
- Empty state melhorado.

## 5. Migração de schema (mínima)

Colunas novas em `portal_documentos` se ainda não existirem: `categoria text`, `descricao text`, `processo_vinculado_id uuid` (fk portal_processos_vinculados), `tamanho_bytes bigint`, `versao int default 1`. Manter `autorizado` boolean já existente.

Coluna `status_sincronizacao text` já existe em `portal_clientes` (confirmar antes de recriar).

## 6. Segurança (RLS)

Confirmar que:
- `portal_documentos`: SELECT policy exige `portal_cliente_id IN (SELECT id FROM portal_clientes WHERE user_id = auth.uid())` E `autorizado = true`.
- `portal_processos_vinculados` / `portal_movimentacoes`: mesmo padrão.
- `client_messages`: manter isolamento já corrigido.

Sem novas tabelas — apenas verificar/ajustar policies existentes se necessário.

---

## Ordem de execução

1. Migração: colunas novas em `portal_documentos` + verificar `status_sincronizacao` em `portal_clientes`.
2. Editar `portal-admin-cliente` e `portal-verificar-codigo` para disparar sync pós-cadastro.
3. Redesign: `PortalLayout`, `PortalHome`, `PortalProcessos` (com banner de sync), `PortalDocumentos`.
4. Refazer `portal-admin/DocumentosAdmin.tsx` com dialog completo e tabela premium.
5. Publicar (bloqueio pré-existente do `crm_leads` continua — reporto ao final).

## Fora de escopo

- Não vou reescrever `portal-sync-processos` (já robusto).
- Não vou mexer no chatbot IA (já isolado por usuário).
- Não vou publicar automaticamente sem antes resolver o achado crítico do `crm_leads` — vou perguntar se você quer que eu corrija essas policies para liberar o deploy.

Confirma para eu executar?
