# WhatsApp Escritório em tempo real com Z-API

## Objetivo
Tornar a Z-API a única integração do WhatsApp Escritório, com mensagens e grupos atualizados em tempo real, sem misturar a conta Comercial e sem depender do botão Sincronizar.

## Diagnóstico confirmado
- Os webhooks ativos chegam à intranet e mensagens válidas são gravadas em cerca de **0,8 a 1,3 segundo**.
- Parte das mensagens `@lid` é descartada quando não encontra uma conversa já conhecida.
- Eventos de entrega/leitura/conexão são registrados, mas não atualizam as mensagens nem o estado da instância.
- A assinatura da lista usa um canal global, sem filtro por setor e sem recuperação explícita após queda.
- O histórico manual não trata grupos nem setor com a mesma segurança do webhook.
- A validação do token do webhook está apenas em modo de observação; instâncias desconhecidas ainda podem cair no Escritório.
- Não há código da Evolution API neste módulo; a integração atual já é Z-API, mas será reforçada e documentada como exclusiva.

## Implementação

### 1. Segurança, auditoria e separação das instâncias
- Validar obrigatoriamente o token secreto do webhook e rejeitar chamadas não autorizadas.
- Validar o `instanceId` recebido contra as duas instâncias configuradas; remover o fallback de instância desconhecida para Escritório.
- Registrar setor, instância, ID do evento e horários de recebimento/processamento sem expor credenciais.
- Garantir que toda busca, criação e atualização use setor e identificador da instância.
- Manter o payload original para auditoria e deduplicar atomicamente pelo ID da mensagem.

### 2. Processamento rápido do webhook
- Persistir conversa e mensagem antes de tarefas demoradas.
- Responder sucesso imediatamente após a gravação essencial.
- Executar transcrição, CRM, IA e enriquecimento de metadados em segundo plano.
- Processar texto, áudio, imagem, vídeo, PDF/documento e figurinha.
- Aplicar eventos de enviado, entregue, lido e falha à mensagem correspondente.
- Registrar conexão e desconexão para recuperação automática da tela.

### 3. Grupos Z-API
- Reconhecer os formatos oficiais `-group` e `@g.us` sem tratá-los como telefone individual.
- Consultar a Z-API para obter nome, foto e participantes quando o webhook não trouxer esses dados.
- Exibir temporariamente “Carregando identificação do grupo…” até o enriquecimento terminar.
- Atualizar automaticamente alterações de nome/foto e reparar grupos antigos sem alterar mensagens existentes.
- Proteger a consulta de grupos e fazê-la respeitar explicitamente Escritório ou Comercial.

### 4. Tempo real e recuperação
- Consultar e assinar conversas somente do setor atual; mensagens somente da conversa aberta.
- Usar canais separados por usuário, setor e conversa, evitando colisões.
- Monitorar queda/timeout da assinatura e recuperar ao voltar à internet ou à aba.
- Atualizar imediatamente mensagem, status, última mensagem, horário, ordenação e não lidas.
- Mostrar envio otimista com estados “enviando”, “enviado”, “entregue”, “lido” ou “falhou”.
- Manter sincronização incremental automática como segurança; o botão continuará apenas para recuperação manual.

### 5. Banco e compatibilidade
- Fazer migração somente aditiva para identificar instância, horários do webhook/gravação e metadados de grupo.
- Corrigir a chave única de conversas para considerar instância/setor, preservando as conversas atuais.
- Manter Realtime habilitado nas tabelas de conversas e mensagens e revisar índices/políticas aplicáveis.
- Não apagar, recriar ou reatribuir mensagens existentes.

### 6. Testes e evidências
- Criar testes automatizados de payloads individuais, grupos, mídias, status, duplicidade e instância inválida.
- Validar webhooks e configuração das duas instâncias no ambiente atual, conforme autorizado, sem publicar o aplicativo.
- Medir `Z-API → webhook`, `webhook → gravação` e `gravação → tela` com os novos horários.
- Testar queda/reconexão, atualização da lista, não lidas e separação Escritório/Comercial no navegador.
- Reparar e validar um grupo antigo que aparece como número.
- Não disparar mensagens reais até ser informado um número e um grupo controlados; envio/recebimento real ficará identificado como pendente se esses destinos não forem fornecidos.

## Segurança de execução
- Backup já iniciado para os arquivos afetados; será corrigido para preservar cada arquivo em sua própria pasta.
- Funções e webhooks Z-API poderão ser atualizados para teste ao vivo, conforme autorização dada.
- O aplicativo não será publicado.
