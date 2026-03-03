

## Plano: CRM WhatsApp Completo dentro de Conversas

### Analise do Estado Atual

O sistema ja possui uma tela de Conversas robusta com:
- Chat em tempo real via Z-API (envio/recebimento)
- Seletor de agente IA por conversa (dropdown no header)
- Toggle IA ativa/pausada
- Envio de arquivos (imagem, PDF, audio)
- Templates de mensagem
- Busca global, favoritos, sincronizacao de leads
- Sidebar de detalhes com notas, responsaveis

**O que falta para CRM completo:**
1. Campo `lead_status` na conversa (Lead, Qualificado, Cliente, Perdido, Em Negociacao, Fechado)
2. Etiquetas visuais de status na lista de conversas
3. Botoes de classificacao dentro da conversa
4. Sincronizacao automatica com Pipeline (tabela `crm_oportunidades`)
5. Filtro por status de lead
6. Botao "Respostas Rapidas" com categorias (alem dos templates ja existentes)
7. Botao "Enviar Contrato" (enviar PDF pre-cadastrado)

### Alteracoes

#### 1. Migracao: Campo `lead_status` em `whatsapp_conversations`

```sql
ALTER TABLE whatsapp_conversations
  ADD COLUMN lead_status text DEFAULT 'novo';
-- valores: novo, lead, qualificado, em_negociacao, cliente, fechado, perdido
```

#### 2. Editar `ConversasTab.tsx`

**Classificacao dentro da conversa (ChatPanel header):**
- Adicionar dropdown "Classificar" ao lado do seletor de agente IA
- Opcoes: Lead, Qualificado, Em Negociacao, Cliente, Fechado, Perdido
- Ao selecionar, atualiza `lead_status` na conversa
- Cria/atualiza registro em `crm_oportunidades` automaticamente quando classificado como Lead ou superior
- Badge colorido no header mostrando status atual

**Etiquetas visuais na lista (ConvItem):**
- Exibir badge colorido com o status do lead ao lado do nome
- Cores: Lead=azul, Qualificado=roxo, Em Negociacao=amarelo, Cliente=verde, Fechado=emerald, Perdido=vermelho

**Filtros por status:**
- Adicionar filtro por status de lead na barra de filtros (junto de Favoritos)
- Dropdown com opcoes de status

**Botao Respostas Rapidas (MessageComposer):**
- Ja existe botao de templates; expandir para mostrar categorias (Atendimento, Honorarios, Documentos, Agendamento)
- Agrupar templates por `category` no dropdown

**Botao Enviar Contrato (MessageComposer):**
- Novo botao com icone de documento
- Abre dialog listando templates do tipo "document" com `file_url`
- Ao selecionar, envia PDF via `zapi-send-message` com `messageType: "document"`

#### 3. Editar `useWhatsapp.ts`

- Adicionar `lead_status` ao tipo `WConversation`
- Criar hook `useUpdateLeadStatus` que atualiza `lead_status` e opcionalmente cria `crm_oportunidades`

#### 4. Integracao automatica com Pipeline

Quando o usuario classifica uma conversa como "lead" ou "qualificado":
- Verificar se ja existe oportunidade vinculada (`lead_id` na conversa)
- Se nao existir, criar em `crm_oportunidades` com nome do contato, telefone e status correspondente
- Atualizar `lead_id` na conversa para vincular

### Arquivos

| Acao | Arquivo |
|------|---------|
| Migracao | Adicionar `lead_status` em `whatsapp_conversations` |
| Editar | `src/pages/whatsapp/ConversasTab.tsx` — classificacao, badges, filtros, contrato |
| Editar | `src/hooks/useWhatsapp.ts` — tipo + hook de status |

### O que ja existe e nao precisa ser reimplementado
- Ativacao de agente IA por conversa (ja funcional)
- Envio de arquivos (imagem, PDF, audio, video)
- Templates de mensagem
- Busca por nome/numero
- Sincronizacao via Z-API
- Notificacoes em tempo real

