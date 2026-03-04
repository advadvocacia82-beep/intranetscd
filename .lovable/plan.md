

## Plano: 3 Ajustes no Módulo de Agentes WhatsApp

### 1. Corrigir botão "Criar novo agente" no Popover da conversa

**Problema:** O botão em `ConversasTab.tsx` (linha 745) usa `window.location.hash = "#ia"` que apenas muda o hash mas não abre o modal de criação.

**Solução:** O Popover está dentro do `ChatPanel` que não tem acesso ao `setNewAgentOpen` do `IATab`. A forma mais simples é navegar para a aba IA E abrir o formulário de criação. Porém, como são abas diferentes, o melhor approach é: ao clicar, ir para `#ia` e usar um query param ou state que o IATab detecte para abrir o modal automaticamente. Alternativa mais prática: adicionar um state local de criação de agente diretamente no `ConversasTab` com o mesmo `NewAgentDialog` que já existe no `IATab`, reaproveitando o `useAgents().createAgent`.

**Arquivo:** `src/pages/whatsapp/ConversasTab.tsx`
- Importar o componente `NewAgentDialog` do IATab (ou extrair para componente compartilhado)
- Adicionar state `newAgentOpen` no `ChatPanel`
- No botão "Criar novo agente", abrir o dialog em vez de mudar hash

### 2. Criar 2 agentes padrão automaticamente

**Solução:** No `IATab.tsx`, adicionar um `useEffect` que verifica se `agents.length === 0` e, se sim, cria automaticamente os 2 agentes (Agendamento e Suporte) com os prompts especificados. Após criar, também cria a config de IA (`ai_config`) com o `behavior_prompt` adequado.

**Arquivo:** `src/pages/whatsapp/IATab.tsx`
- `useEffect` no `IATab` que roda quando agents carregam
- Se vazio, chama `createAgent` duas vezes com os dados padrão
- Após criar, salva o `behavior_prompt` via `saveConfig`

### 3. Integração automática com Z-API ao criar agente

**Problema:** O `NewAgentDialog` pede `zapi_instance_id` e `zapi_token` manualmente.

**Solução:** Buscar automaticamente os dados da primeira instância Z-API já cadastrada (`whatsapp_agents` existente que tenha instance_id/token preenchidos) ou usar os secrets `ZAPI_INSTANCE_ID` e `ZAPI_TOKEN`. Como os secrets não são acessíveis no frontend, o melhor é: buscar do primeiro agente existente que tenha esses dados, ou buscar da tabela de configurações. Na prática, simplificaremos o `NewAgentDialog` removendo os campos Z-API e preenchendo automaticamente com os dados do primeiro agente existente ou da instância padrão.

**Arquivos:**
- `src/pages/whatsapp/IATab.tsx` — simplificar `NewAgentDialog` (remover campos Z-API, auto-preencher)
- `src/hooks/useWhatsapp.ts` — no `createAgent`, buscar Z-API data do primeiro agente existente e copiar

### Resumo de Arquivos

| Ação | Arquivo |
|------|---------|
| Editar | `src/pages/whatsapp/ConversasTab.tsx` — dialog de criar agente no popover |
| Editar | `src/pages/whatsapp/IATab.tsx` — agentes padrão + simplificar dialog |
| Editar | `src/hooks/useWhatsapp.ts` — auto-fill Z-API data no createAgent |

