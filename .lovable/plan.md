## Decisões assumidas (você pulou as perguntas)

1. **Instância**: reaproveitar `ZAPI_INSTANCE_ID_COMERCIAL` + `ZAPI_TOKEN_COMERCIAL` + `ZAPI_CLIENT_TOKEN_COMERCIAL` (já configurados). Mesmo provider, instância dedicada do Comercial — totalmente isolada da `/whatsapp` principal.
2. **Sidebar**: "Comercial" vira grupo expansível com 4 rotas próprias: WhatsApp, CRM, Agenda, Automação. Remove o `ComercialIndex` com tabs.
3. **Histórico**: manter. Conversas com `sector='comercial'` aparecem no novo módulo desde o dia 1.

---

## Escopo da entrega

### 1. Reestrutura de rotas e sidebar
- Novas rotas: `/comercial/whatsapp` (default), `/comercial/crm`, `/comercial/agenda`, `/comercial/automacao`.
- `AppSidebar`: grupo "Comercial" expansível (ícone MessageSquare) com 4 sub-itens.
- `/comercial` → redirect para `/comercial/whatsapp`.
- Remover `ComercialIndex.tsx` (tabs) — substituído por rotas.

### 2. WhatsApp Comercial — UI nova do zero (`/comercial/whatsapp`)
Componente novo `ComercialWhatsApp.tsx` (NÃO reusa `CentralAtendimento` para garantir estabilidade visual). Layout grid CSS fixo de 3 colunas, sem reflow:

```text
┌─────────────┬──────────────────────────┬──────────────┐
│ ConvList    │ ChatThread               │ LeadPanel    │
│ 320px       │ 1fr                      │ 320px        │
│             │                          │              │
│ [busca]     │ [header contato]         │ [foto/nome]  │
│ ─────────   │ ─────────────────────    │ ─────────    │
│ contato 1   │  bolhas msgs (scroll)    │ status lead  │
│ contato 2   │                          │ [Qualificar] │
│ ...         │                          │ [Agendar]    │
│             │ ─────────────────────    │ [Abrir CRM]  │
│             │ [input fixo bottom]      │              │
└─────────────┴──────────────────────────┴──────────────┘
```

Regras de estabilidade (sem jitter):
- Grid `grid-cols-[320px_1fr_320px]` fixo, sem animações de largura.
- Lista de conversas com `react-window` (virtualização) — altura de linha fixa 72px.
- Sem score flutuante, sem cards que sobem/descem, sem badges animados.
- Bolhas estilo WhatsApp real: verde-comercial (próprias) à direita, branco/cinza à esquerda; timestamp inline, tick duplo, avatar só na 1ª da sequência.
- Input fixo no fundo via `sticky bottom-0`; nunca empurra layout.
- Realtime via Supabase channel — atualiza estado sem reordenar lista no meio do scroll.

### 3. Painel direito (lead)
Dados puxados de `crm_leads` ligados ao telefone:
- Foto, nome, telefone, tags
- Etapa atual no Kanban (badge fixo)
- Última interação
- Botões: "Qualificar lead" (abre dropdown Novo/Interessado/Qualificado/Frio), "Criar agendamento" (modal → `agenda_eventos`), "Abrir no CRM" (link para `/comercial/crm?lead=`).

### 4. Toggle Auto-qualificação IA
Header do módulo (acima das 3 colunas): switch único `comercial_auto_qualify` (já existe em `system_settings`). ON: trigger DB `trg_comercial_auto_qualify` segue ativo. OFF: chat puro.

### 5. CRM como rota própria (`/comercial/crm`)
- Mover `PipelinePage` existente → renderizar em rota dedicada.
- Etapas fixas: Novo Lead, Contato Feito, Proposta, Negociação, Fechado.
- Drag-and-drop já existente preservado.
- Suporte a `?lead=<id>` para abrir card direto.

### 6. Agenda como rota própria (`/comercial/agenda`)
- Reutilizar `AgendaCalendario` filtrado para eventos do tipo `comercial`.
- Visão semanal e mensal (já suportadas).
- Botão "Novo agendamento" pré-preenchendo lead se vier de `?lead=`.

### 7. Automação (`/comercial/automacao`)
- Manter `AutomacoesPage` existente.
- Adicionar topo: status da instância Z-API Comercial (conectada/desconectada) + toggle global de auto-qualificação.

### 8. Integração de fluxo
- WhatsApp recebe msg → trigger cria/atualiza `crm_leads` (já existe) → painel direito reflete → botão "Agendar" cria `agenda_eventos` vinculado → CRM mostra interação.

---

## Detalhes técnicos

**Arquivos novos:**
- `src/pages/comercial/ComercialWhatsApp.tsx` — layout grid 3 colunas
- `src/pages/comercial/components/ConvList.tsx` — lista virtualizada
- `src/pages/comercial/components/ChatThread.tsx` — bolhas + input fixo
- `src/pages/comercial/components/LeadPanel.tsx` — painel direito
- `src/hooks/useComercialWhatsapp.ts` — fetch + realtime, filtra `sector='comercial'`
- `src/hooks/useComercialSend.ts` — envia via edge `whatsapp-send-comercial`
- `supabase/functions/whatsapp-send-comercial/index.ts` — usa secrets `*_COMERCIAL`

**Arquivos alterados:**
- `src/App.tsx` — novas rotas, remove `/comercial` com tabs
- `src/components/layout/AppSidebar.tsx` — grupo Comercial expansível
- `src/pages/comercial/ComercialIndex.tsx` — vira redirect

**Sem alterações de schema** (tabelas existem). Sem migrations.

**Pacotes:** `react-window` para virtualização.

---

## Fora de escopo (mantém como está)
- Webhooks de recebimento (já cobertos por `wa-webhook-comercial`).
- Modelos de IA / prompts de qualificação.
- `/whatsapp` (Central principal) — intocada.

Confirma que posso seguir com esses defaults? Se sim, respondo "vai" e executo.