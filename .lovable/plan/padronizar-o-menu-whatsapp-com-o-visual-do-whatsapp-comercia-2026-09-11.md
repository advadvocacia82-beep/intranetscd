# Padronizar o menu WhatsApp com o visual do WhatsApp Comercial

## Objetivo

O menu **WhatsApp** (escritório) passa a ter exatamente o mesmo visual claro, organização e comportamento do **WhatsApp Comercial**, sem misturar as duas contas.

## O que muda na tela

- Sai o layout escuro e a barra estreita de ícones do menu WhatsApp.
- Entra o mesmo cabeçalho claro: ícone, nome do canal, status Online/Offline, botão **Sincronizar** e menu de opções (⋮).
- Mesma lista de conversas à esquerda (foto, nome, última mensagem, horário, contador de não lidas) e mesma área de mensagens à direita.
- Mesmo comportamento no celular: lista primeiro, conversa em tela cheia ao abrir.
- Título e status refletem a conta: "WhatsApp Escritório" no menu principal, "WhatsApp Comercial" no comercial.

## Nada se perde

As funções que hoje ficam nas abas laterais do menu WhatsApp (Agentes IA, Contatos, Tags, Logs, Analytics, Configurações) continuam disponíveis, reunidas no menu de opções (⋮) do novo cabeçalho, abrindo em painel/tela própria.

## Contas separadas

Cada menu continua ligado só à sua conta: número, conversas, contatos, atendentes, agentes de IA, instância e histórico. O filtro por setor (`atendimento` / `comercial`) e as funções de sincronização/QR de cada conta permanecem distintos — nenhum dado é compartilhado.

## Detalhes técnicos

1. Backup em `.backups/whatsapp-unificado-<data>/` com `CentralAtendimento.tsx`, `ConversasTab.tsx` e `ComercialWhatsApp.tsx`.
2. Extrair a tela do Comercial para `src/components/whatsapp/WhatsAppWorkspace.tsx`, recebendo uma configuração por setor:
   - `sector`, `titulo`
   - funções de borda: sincronizar mensagens/perfil, status/QR, diagnósticos
   - links de configuração e de agentes (`?sector=`)
   - blocos extras opcionais no menu ⋮
3. `src/config/whatsappSetores.ts` com as duas configurações:
   - comercial: `comercial-sync-messages`, `comercial-sync-profile`, `zapi-comercial-qr`, `comercial-wa-diagnostics`, `comercial-wa-settings`
   - atendimento: `zapi-sync-history`, `zapi-diagnostics`, `zapi-test-connection`, abas atuais (Agentes IA, Contatos, Tags, Logs, Analytics, Configurações) no menu ⋮
4. `/comercial/whatsapp` renderiza `WhatsAppWorkspace` com a config comercial (mesma aparência de hoje).
5. `/whatsapp` passa a renderizar `WhatsAppWorkspace` com a config de atendimento; `CentralAtendimento` deixa de ser a tela padrão, mas as abas continuam sendo reaproveitadas dentro do ⋮.
6. Ajustes responsivos revisados nos dois menus.

## Testes

- Tipos e suíte de testes do projeto.
- Navegador: abrir conversa, enviar/receber, anexo, áudio, busca, não lidas, sincronizar — nos dois menus, em desktop e celular.
- Conferir que as listas não se cruzam (conversas do comercial não aparecem no principal e vice-versa).
- Capturas dos dois menus lado a lado antes de qualquer publicação. Sem publicar sem sua autorização.
