
## Diagnóstico confirmado e plano de ação

### O que os testes revelaram agora mesmo

**Prova 1 — Webhook funciona perfeitamente:**
Enviei um payload de teste manualmente para o `zapi-webhook` e a mensagem foi salva no banco em milissegundos. O código está 100% correto.

**Prova 2 — Z-API nunca chamou o sistema:**
A tabela `whatsapp_webhook_logs` tem apenas 7 registros, TODOS de testes manuais. Nenhum veio do Z-API real. Quando você enviou "testando", o Z-API simplesmente não chamou a URL.

**Prova 3 — Diagnóstico retornou erro crítico:**
```json
"received": { "error": "NOT_FOUND", "message": "Unable to find matching target resource method" }
```
O Z-API não reconhece os endpoints de consulta de webhook quando tentamos verificar o que está configurado. Isso indica que a instância pode estar numa versão diferente da API ou os endpoints mudaram.

**Causa raiz identificada:**
O `zapi-setup-webhook` retorna `allOk: true` e a URL é aceita, mas os eventos reais não chegam. Há duas possibilidades:

1. **O Z-API está entregando para uma URL anterior** (de uma versão antiga da função, antes do projeto ser atualizado). O setup grava na instância atual, mas talvez o telefone esteja conectado a outra sessão.
2. **O número conectado no Z-API precisa de reconexão** (scan do QR Code novamente) para os webhooks serem "reativados".

**Mensagem fantasma ainda existente:**
A conversa "fé." com `phone="@"` e `unread_count=1` ainda está no banco. Precisa ser deletada.

---

### O que será feito

**Parte 1 — Limpeza do banco de dados**

Migration SQL para:
- Deletar a conversa fantasma com `contact_phone = '@'` (ID: `f6666dab-...`)
- Deletar todas as conversas e mensagens criadas por `zapi-sync-history` com dados inválidos (`phone = "0"` ou `phone = "@"` ou `last_message_at IS NULL` sem mensagens reais)
- Garantir que `supabase_realtime` está ativo nas tabelas corretas

**Parte 2 — Novo painel de diagnóstico completo (ConfiguracoesTab)**

O painel atual não mostra informações suficientes. Será adicionado um **painel de diagnóstico completo** na aba Configurações > Webhook que mostra:

- Status da instância (conectado/desconectado, smartphone conectado)
- Instance ID em uso (para o usuário comparar com o painel Z-API)
- **Últimos 20 eventos recebidos** em tempo real (da tabela `whatsapp_webhook_logs`)
- Botão "Forçar reconfiguração de webhook" que chama o `zapi-setup-webhook`
- Botão "Testar webhook agora" que envia um payload de teste interno e verifica se a mensagem aparece

**Parte 3 — Melhoria no zapi-setup-webhook**

A função atual usa endpoints que retornam NOT_FOUND. Será reescrita para usar APENAS o endpoint `update-every-webhooks` que foi confirmado como funcional (`ok: true`), e também chamará o endpoint `/update-webhook-received` com o formato correto da versão atual da Z-API.

Além disso, após configurar, a função fará uma **verificação de retorno** chamando GET na instância para confirmar se a URL ficou gravada, e incluirá esse resultado no log.

**Parte 4 — Instrução clara para o usuário**

Será adicionada na interface uma caixa de instrução visual explicando:
- Qual é o Instance ID sendo usado
- Como verificar se corresponde ao Z-API
- O passo a passo para reconectar o telefone no Z-API (para reativar os webhooks)

---

### Arquivos a modificar

1. **Migration SQL** — Limpar conversas/mensagens fantasma (`phone = '@'`, `phone = '0'`)
2. **`supabase/functions/zapi-setup-webhook/index.ts`** — Usar apenas endpoints confirmados como funcionais, adicionar verificação pós-configuração
3. **`src/pages/whatsapp/ConfiguracoesTab.tsx`** — Painel de diagnóstico completo com logs em tempo real, botão de teste de webhook, instruções visuais claras

### Resultado esperado

- Banco limpo sem conversas/mensagens fantasma
- Interface com diagnóstico claro mostrando o que está e o que não está funcionando
- Instruções claras para o usuário verificar e reconectar o Z-API se necessário
- Quando o Z-API começar a entregar (após reconexão ou correção do token), as mensagens aparecerão imediatamente
