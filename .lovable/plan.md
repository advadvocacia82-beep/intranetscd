

## Plano: Corrigir Bugs do Menu Aniversariantes

### Diagnóstico

1. **Status "Falhou" incorreto nos cards**: O Z-API retorna HTTP 200 com `messageId` — os envios estão funcionando. O problema é que a edge function `send-birthday-greetings` marca como `alreadySent` qualquer cliente que tenha QUALQUER log no dia (inclusive "failed"), impedindo o reenvio automático. Além disso, o status nos cards pode não atualizar corretamente após reenvio manual.

2. **Deduplicação errada na edge function**: Linhas 98-106 de `send-birthday-greetings` verificam se existe QUALQUER log para o cliente no dia, sem filtrar por status. Deveria ignorar apenas clientes com status "sent".

3. **Testar Envio sem opção de vídeo customizado**: O botão "Testar Envio" só usa o vídeo do template padrão. Falta opção de enviar um vídeo específico para teste.

---

### Correções

#### 1. Edge Function `send-birthday-greetings` — Fix deduplicação

Alterar a query de deduplicação para só pular clientes com status `"sent"`:

```sql
.eq("status", "sent")
```

Assim, clientes que falharam no automático serão reenviados na próxima execução.

#### 2. Frontend — Status dos cards após reenvio

- Alterar `sentClientIds` para processar logs em ordem **descendente** (mais recente primeiro) e usar o status mais recente como definitivo. Se o mais recente for "sent", mostra "Enviado"; se for "failed", mostra "Falhou".
- Na query `birthday-logs`, ordenar por `created_at desc` e no memo pegar apenas o primeiro registro por `client_id` (o mais recente).

#### 3. Frontend — Invalidação dupla para garantir atualização

Após `handleSendGreeting` concluir, adicionar `await` nas invalidações para garantir que os dados atualizem antes de limpar o loading.

#### 4. Testar Envio — Adicionar upload de vídeo para teste

No `TestSendDialog`:
- Adicionar input para upload de vídeo temporário (sem salvar no storage como padrão)
- O vídeo de teste é enviado direto via base64 ou URL temporária
- Manter toggle "Incluir vídeo" com opção de usar vídeo do template OU vídeo de teste

#### 5. BirthdayHistoryPanel — Reenvio corrige status

Após reenvio bem-sucedido no histórico, garantir que o toast e o refetch atualizem corretamente a listagem.

---

### Arquivos

| Arquivo | Ação |
|---------|------|
| `supabase/functions/send-birthday-greetings/index.ts` | Fix deduplicação: filtrar `.eq("status", "sent")` |
| `src/pages/advbox/AdvboxAniversariantes.tsx` | Fix `sentClientIds` para usar log mais recente; melhorar `TestSendDialog` com upload de vídeo para teste; await nas invalidações |
| `src/components/advbox/BirthdayHistoryPanel.tsx` | Garantir invalidação correta após reenvio |

