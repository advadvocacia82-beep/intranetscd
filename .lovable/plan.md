## Plano: Reformulação Completa do Menu Agenda com Google Calendar

### Observação Importante

Você mencionou **3 atualizações**, porém apenas a **Atualização 1 (Agenda)** foi detalhada nesta mensagem. Vou planejar e implementar a Atualização 1 completa. Envie as Atualizações 2 e 3 em seguida.

### Pré-requisito: Secrets Faltando

Os secrets `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` **não existem** no projeto. Precisarei solicitar que você os adicione antes de implementar a integração OAuth.

---

### Arquitetura

```text
┌─────────────────────────────────────────────┐
│  AgendaCalendario.tsx (reescrita completa)   │
│  - Mês / Semana / Dia (3 views)             │
│  - Badge Google Calendar conectado           │
│  - Eventos coloridos por origem              │
│  - Modal detalhes + editar/cancelar          │
│  - Formulário novo agendamento               │
└───────────────┬─────────────────────────────┘
                │ supabase.functions.invoke()
    ┌───────────┼───────────────┐
    ▼           ▼               ▼
google-calendar  google-calendar  agendamentos
-auth (OAuth)   -sync (CRUD)     (tabela local)
```

### 1. Migração SQL

Criar duas tabelas:

- `google_calendar_tokens` — armazena access/refresh tokens por user
- `agendamentos` — eventos com campos: cliente_nome, cliente_telefone, tipo_atendimento, data_hora, observacoes, google_event_id, origem (intranet/whatsapp/google), status

RLS: cada usuário acessa apenas seus registros.

### 2. Edge Function: `google-calendar-auth`

Duas operações via query param `action`:

- `**authorize**`: Gera URL OAuth do Google com escopos calendar + calendar.events, redirect para `https://intranetscd.lovable.app/auth/google/callback`
- `**callback**`: Recebe `code`, troca por tokens via Google, salva em `google_calendar_tokens`
- `**refresh**`: Renova access_token usando refresh_token quando expirado

### 3. Edge Function: `google-calendar-sync`

Operações:

- `**list**`: Busca eventos do Google Calendar (timeMin/timeMax) usando access_token do usuário. Renova token se expirado.
- `**create**`: Cria evento no Google Calendar + registro em `agendamentos`
- `**update**`: Atualiza evento no Google Calendar + registro local
- `**delete**`: Cancela evento no Google Calendar + atualiza status local
- `**available-slots**`: Função `getAvailableSlots(date)` — cruza Google Calendar + agendamentos locais, retorna horários livres entre 08:00-18:00 (seg-sex)

### 4. Rota `/auth/google/callback`

Criar página simples `src/pages/auth/GoogleCallback.tsx`:

- Captura `code` da URL
- Chama edge function `google-calendar-auth?action=callback`
- Redireciona para `/utilidades/agenda` com toast de sucesso

### 5. Reescrita de `AgendaCalendario.tsx`

**Header:**

- Badge "Google Calendar Sincronizado" (verde) ou botão "Conectar Google Calendar"
- Toggle Mês | Semana | Dia

**Vista Mês:**

- Grade 7 colunas, pontinhos coloridos por origem (azul=Intranet, verde=Google, amarelo=WhatsApp)

**Vista Semana:**

- Colunas seg-sex, blocos horários posicionados verticalmente

**Vista Dia:**

- Timeline vertical com blocos de eventos detalhados

**Eventos:**

- Unificados: tabela `agendamentos` (locais) + eventos Google Calendar (remotos)
- Cor por origem

**Modal de detalhes:** ao clicar evento, abre dialog com info completa + botões Editar/Cancelar

**Formulário "+ Novo Agendamento":**

- Cliente nome, telefone WhatsApp, tipo atendimento, data/hora, observações
- Salva em `agendamentos` + cria no Google Calendar (se conectado)

### 6. Hook `useAgendamentos.ts`

Novo hook dedicado substituindo `useAgenda`:

- Query que busca agendamentos locais + eventos Google Calendar (merge)
- Mutations para criar/editar/cancelar com sync Google
- Query `useGoogleCalendarStatus` (verifica se token existe e é válido)
- Query `useAvailableSlots(date)`

### 7. Rotas e Sidebar

- Adicionar rota `/auth/google/callback` no App.tsx
- Manter rota `/utilidades/agenda` existente

### Arquivos


| Ação       | Arquivo                                            |
| ---------- | -------------------------------------------------- |
| Migração   | `google_calendar_tokens` + `agendamentos`          |
| Criar      | `supabase/functions/google-calendar-auth/index.ts` |
| Criar      | `supabase/functions/google-calendar-sync/index.ts` |
| Criar      | `src/pages/auth/GoogleCallback.tsx`                |
| Criar      | `src/hooks/useAgendamentos.ts`                     |
| Reescrever | `src/pages/utilidades/AgendaCalendario.tsx`        |
| Editar     | `src/App.tsx` — rota callback                      |
