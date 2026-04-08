

## Plano: Corrigir Aniversariantes — Atualizar Credenciais Z-API + Melhorias

### Diagnóstico

Todos os envios estão falhando com o erro: **"To continue sending a message, you must subscribe to this instance again"**. A instância Z-API foi renovada (screenshot mostra status PAGA) com novas credenciais:

- **Instance ID**: `3EEFDEEACA10F16F22409641B549A608`
- **Token**: `CDE9E3B230FCDBB542AB7057`

Os secrets `ZAPI_INSTANCE_ID` e `ZAPI_TOKEN` precisam ser atualizados com esses novos valores. O cron job já está configurado corretamente (`0 12 * * *` = 09:00 BRT).

---

### 1. Atualizar Secrets Z-API

Solicitar ao usuário que insira os novos valores para:
- `ZAPI_INSTANCE_ID` → `3EEFDEEACA10F16F22409641B549A608`
- `ZAPI_TOKEN` → `CDE9E3B230FCDBB542AB7057`

Isso resolve imediatamente o erro de todos os envios.

### 2. Botão "Reenviar" no Histórico

Adicionar coluna "Ações" na tabela do `BirthdayHistoryPanel` com botão **Reenviar** para registros com status `failed`. O reenvio:
- Chama `zapi-send-message` com os dados do log original
- Insere novo registro com `sent_type: 'manual'`
- Invalida queries para atualizar a UI

### 3. Botão "Reenviar" nos cards com falha

No `renderClientCard`, quando `wasSent === "failed"`, mostrar botão **"Reenviar"** em vez de ocultar o botão de envio.

### 4. Validação de duração do vídeo (max 1 minuto)

No `VideoUploadSection`, após selecionar arquivo:
- Criar elemento `<video>` temporário para ler `duration`
- Se `duration > 60`, bloquear upload com toast de erro
- Manter validação de formato (.mp4/.mov) e tamanho (20MB)

### 5. Variáveis dinâmicas adicionais

Adicionar suporte a `{{primeiro_nome}}` e `{{data_aniversario}}` no frontend (envio manual) e na edge function `send-birthday-greetings` (envio automático). Atualizar documentação de variáveis na UI do editor de templates.

### 6. Stats filtrados por período no Histórico

Os totalizadores atuais contam todos os logs. Ajustar para respeitar o filtro de período selecionado.

### 7. Melhorar exibição de erros

Parsear `error_message` como JSON quando possível e exibir apenas o campo `error` de forma legível, com tooltip para ver a mensagem completa.

---

### Arquivos

| Arquivo | Ação |
|---------|------|
| Secrets `ZAPI_INSTANCE_ID` e `ZAPI_TOKEN` | Atualizar valores |
| `src/components/advbox/BirthdayHistoryPanel.tsx` | Botão Reenviar, stats filtrados, erro legível |
| `src/pages/advbox/AdvboxAniversariantes.tsx` | Reenviar em cards com falha, validação vídeo 1min, novas variáveis |
| `supabase/functions/send-birthday-greetings/index.ts` | Variáveis `{{primeiro_nome}}` e `{{data_aniversario}}` |

