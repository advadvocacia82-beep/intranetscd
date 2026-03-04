

## Plano: Corrigir 3 Problemas do Agente de Agendamento

### Análise das Causas Raiz

**1. Mensagens duplicadas — 2 causas identificadas:**
- **Causa A:** Existem DOIS webhooks ativos (`zapi-webhook` e `zapi-multi-webhook`) que AMBOS recebem a mesma mensagem do Z-API e ambos chamam `zapi-ai-respond`. Resultado: 2 respostas da IA.
- **Causa B:** O mecanismo de cooldown no `zapi-ai-respond` usa um `Map` em memória (linha 9), mas edge functions são efêmeras — cada invocação cria uma nova instância, então o Map está sempre vazio. O cooldown nunca funciona.
- **Causa C:** Quando é a primeira mensagem, o sistema envia `initial_message` (linha 268-269) E depois continua para gerar uma resposta de IA adicional, resultando em 2 mensagens.

**2/3. Google Calendar não consultado — causa:**
- A função `getAvailableSlots` no `zapi-ai-respond` chama `google-calendar-sync` com `Authorization: Bearer ${anonKey}` (anon key).
- Porém, `google-calendar-sync` usa `supabase.auth.getClaims(token)` para extrair o `userId` — o anon key NÃO é um JWT de usuário, então `getClaims` falha com 401.
- Como resultado, a chamada de slots disponíveis falha silenciosamente (retorna array vazio), e a IA nunca recebe os horários reais.
- O mesmo problema afeta `createAppointment` — o evento nunca é criado no Google Calendar.

---

### Correções

#### 1. `zapi-ai-respond` — Eliminar duplicidades

- Remover o `Map` de cooldown em memória (inútil em edge functions)
- Substituir por dedup no banco: antes de responder, verificar se já existe uma resposta IA nos últimos 15 segundos para esta conversa
- Quando `initial_message` for enviado na primeira interação, fazer `return` imediato (não gerar resposta IA adicional para a mesma mensagem)

#### 2. `google-calendar-sync` — Aceitar chamadas service-role

- Modificar para aceitar `userId` no body quando chamado com service role key (sem exigir JWT de usuário)
- Manter o fluxo atual de JWT para chamadas do frontend
- Isso permite que `zapi-ai-respond` passe o `userId` do dono da conversa

#### 3. `zapi-ai-respond` — Usar service role key nas chamadas

- Trocar `anonKey` por `serviceRoleKey` nas chamadas para `google-calendar-sync`
- Passar `userId` no body de `getAvailableSlots` e `createAppointment`
- Isso garante que a consulta de disponibilidade e criação de eventos usem o token Google Calendar do usuário correto

### Arquivos

| Ação | Arquivo |
|------|---------|
| Editar | `supabase/functions/zapi-ai-respond/index.ts` — dedup via DB + service role key + return após initial_message |
| Editar | `supabase/functions/google-calendar-sync/index.ts` — aceitar userId via body com service role |

