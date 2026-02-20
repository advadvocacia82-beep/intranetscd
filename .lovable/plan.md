
# Plano: Controles de IA — Por Conversa e Global

## O que existe atualmente

- **Por conversa**: já existe um Switch "IA Ativa" no painel lateral de detalhes da conversa (botão `>` direito), mas está oculto e pouco acessível.
- **Global**: o campo `is_active` existe na tabela `ai_assistant_config`, mas não há um botão de liga/desliga visível na interface.

## O que será implementado

### 1. Botão de desativar IA por conversa — visível no chat

Atualmente o toggle de IA fica escondido no painel lateral de detalhes. Será adicionado um botão **"IA: Ativa / Desativada"** diretamente na **barra superior do chat** (ao lado do nome do contato), para que seja possível ligar/desligar a IA daquela conversa com um clique, sem precisar abrir o painel lateral.

**Onde:** `src/pages/whatsapp/ConversasTab.tsx` — no componente de cabeçalho do chat ativo (onde aparece o nome do contato, o botão de info, etc.)

O switch existente no `DetailSidebar` permanece como está, mas o novo botão no cabeçalho torna o controle muito mais acessível.

**Visual:**
```
[Avatar] Leonardo Ribeiro      [🤖 IA Ativa ●] [ℹ️] [>]
```
Quando desativada:
```
[Avatar] Leonardo Ribeiro      [🤖 IA Pausada ○] [ℹ️] [>]
```

### 2. Switch global de IA na aba de Inteligência Artificial

Na aba **IA** da Central de Atendimento, logo abaixo do seletor de agente, será adicionado um card de destaque com o **switch global**:

```
┌─────────────────────────────────────────────────┐
│  🤖  IA Respondendo Automaticamente    [ ● ON ] │
│  A IA responde mensagens recebidas neste agente │
└─────────────────────────────────────────────────┘
```

Quando desligado:
```
┌─────────────────────────────────────────────────┐
│  🤖  IA Desativada                    [ ○ OFF ] │
│  Nenhuma resposta automática será enviada       │
└─────────────────────────────────────────────────┘
```

Este switch altera o campo `is_active` na tabela `ai_assistant_config` para o agente selecionado. O `zapi-ai-respond` já verifica esse campo antes de responder (`if (!finalAiConfig?.is_active) return skipped`), então a lógica de backend já funciona corretamente.

## Arquivos a modificar

### `src/pages/whatsapp/ConversasTab.tsx`
- Localizar o cabeçalho do chat ativo (componente com o nome do contato e botões de ação)
- Adicionar botão/badge clicável de toggle de IA ao lado dos controles existentes
- Usar o hook `useToggleAiDisabled` já importado e disponível

### `src/pages/whatsapp/IATab.tsx`
- Logo abaixo do `AgentSelector` e antes das sub-abas (Perfil, Trabalho, Treinamentos, Intenções)
- Adicionar um `Card` com `Switch` para `is_active`
- O switch chama `saveConfig.mutate({ is_active: !config.is_active })`
- Exibir estado visual claro: verde quando ativa, cinza quando inativa

## Sem mudanças de banco de dados

Tudo já existe:
- `whatsapp_conversations.ai_disabled` — campo para controle por conversa
- `ai_assistant_config.is_active` — campo para controle global por agente
- `useToggleAiDisabled` — hook já implementado
- `saveConfig` — mutation já implementada

A implementação é puramente de UI.
