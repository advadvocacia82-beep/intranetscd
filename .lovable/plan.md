
# Reconstrução do CRM Comercial + WhatsApp + Pipeline Inteligente

Projeto grande. Vou entregar em **4 fases incrementais** para validarmos cada etapa antes da próxima. Cada fase é funcional por si só.

---

## Fase 1 — Fundação de dados e eventos (backend)

Sem isso, nada do resto fica confiável.

1. **Schema CRM revisado** (migration):
   - Adicionar em `crm_leads`: `etapa` (enum nova com 10 estágios), `whatsapp_conversation_id`, `profile_picture_url`, `last_message_at`, `last_message_preview`, `ai_paused`, `manual_override_at`, `meta_ads_campaign`.
   - Nova tabela `crm_pipeline_events` (event log: `lead_id`, `tipo`, `payload`, `created_at`) — fonte única de verdade para timeline e métricas.
   - Índices em `etapa`, `last_message_at`, `whatsapp_conversation_id`.

2. **Sincronização WhatsApp → CRM** (edge function nova `crm-sync-from-whatsapp` + trigger):
   - Toda mensagem inbound em `whatsapp_conversations` setor `comercial` cria/atualiza lead.
   - Extrai nome (regex já existe em `comercial-auto-agent`) e grava em `crm_leads.nome` + `whatsapp_conversations.contact_name`.
   - Atualiza `last_message_at`, `last_message_preview`, `profile_picture_url`.
   - Avança etapa automaticamente conforme heurística (primeira msg → "Novo Lead"; bot respondeu → "Primeiro Contato"; nome+intenção → "Qualificado"; handoff disparado → "Aguardando Agendamento").
   - **Regra de ouro**: se `manual_override_at` existe e é mais recente que o evento, **não** sobrescreve etapa.

3. **Realtime**: habilitar `supabase_realtime` em `crm_leads` e `crm_pipeline_events`.

---

## Fase 2 — Novo Kanban e Card de Lead (UI)

Substitui `src/pages/crm/Pipeline.tsx` e `src/pages/comercial/PipelinePage.tsx` por nova página `ComercialPipeline.tsx`:

- **10 colunas** conforme especificação (Novo Lead → Fechado Perdido).
- **Card novo** com: foto WhatsApp (fallback inicial), nome ou "Lead sem nome", número formatado, badge origem (Meta Ads/Orgânico), última mensagem (truncada), timestamp relativo ("há 3 min"), dot verde se ativo nas últimas 5 min, botão "Abrir conversa" (deeplink `/comercial/whatsapp?conv=<id>`).
- **Drag & drop** entre colunas (usar `@dnd-kit/core` já no projeto se disponível, senão `react-beautiful-dnd`). Soltar grava `manual_override_at = now()` + evento `stage_updated_manual`.
- **Realtime subscription** em `crm_leads`: cards entram/saem/movem sem refresh.
- **Edição inline**: clicar nome → editar; menu "..." → pausar IA, editar status, abrir detalhes.

---

## Fase 3 — Header de KPIs + Dashboard de Gráficos

Bloco superior na nova página:

- **6 KPI cards**: Leads hoje, Em qualificação, Prontos p/ agendar, Conversão WA→reunião (%), Tempo médio 1ª resposta, Perdidos hoje.
- **4 gráficos** (recharts, já no projeto):
  1. Funil horizontal (Novo→Fechado) com contagens.
  2. Pie: origem dos leads.
  3. Bar: tempo médio resposta / qualificação / agendamento.
  4. Bar empilhada: taxa de avanço entre etapas (últimos 30 dias).

Tudo lê de `crm_leads` + `crm_pipeline_events`.

---

## Fase 4 — Integração fina + insights

- **Deeplink bidirecional**: card → conversa, conversa → painel lateral do lead com timeline de eventos.
- **Atualização de foto**: edge function `comercial-fetch-profile-pic` chama Z-API `/profile-picture` no primeiro contato e em cada abertura de conversa (cache 24h).
- **Painel de insights**: top origens convertendo, tempo médio de fechamento, taxa de resposta do bot.
- **Pausar IA por lead**: botão no card que seta `crm_leads.ai_paused = true` e `whatsapp_conversations.ai_disabled = true`.

---

## Detalhes técnicos

- Stack: React Query (invalidate por evento realtime), Tailwind, shadcn, recharts, dnd-kit.
- Edge functions novas: `crm-sync-from-whatsapp`, `comercial-fetch-profile-pic`. Atualizar `comercial-auto-agent` para emitir eventos em `crm_pipeline_events`.
- Migrations seguem padrão GRANT → RLS → POLICY.
- Mantém compatibilidade com `crm_leads` atual (campos adicionados, não removidos).
- Rota nova: `/comercial/pipeline` substitui o antigo (rota velha redireciona).

---

## Entregáveis por fase

| Fase | Entrega | Valida o quê |
|------|---------|--------------|
| 1 | Migrations + edge `crm-sync-from-whatsapp` + realtime | Leads aparecem/atualizam no banco ao receber WA |
| 2 | Nova `/comercial/pipeline` com Kanban drag&drop + cards ricos | Visual + controle manual |
| 3 | Header KPIs + 4 gráficos | Insight de dados |
| 4 | Foto perfil + timeline + insights + pause IA | Polimento final |

---

## Perguntas antes de começar

1. **Posso começar pela Fase 1 agora** (migrations + sync backend) e te mostrar leads chegando no banco antes de tocar UI?
2. Os **10 estágios** estão fechados ou quer ajustar nomes/quantidade?
3. Drag & drop: prefere **dnd-kit** (moderno, já comum em projetos React 18) ou outra lib específica?
4. Quer manter a página atual `/crm/pipeline` (genérica, oportunidades+leads) funcionando em paralelo, ou substituir tudo pela nova `/comercial/pipeline`?

Confirma essas 4 e eu já mando a Fase 1.
