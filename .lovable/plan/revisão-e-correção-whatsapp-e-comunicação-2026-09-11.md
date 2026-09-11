# Revisão e correção — WhatsApp e Comunicação

## Diagnóstico confirmado

- Conversas numéricas são, em grande parte, identificadores `@lid` gravados como telefone quando a Z-API não conseguiu relacioná-los ao contato real.
- O histórico aparece vazio ou incompleto porque existem conversas duplicadas com mensagens divididas, 89 conversas sem mensagens e limite fixo de 500 mensagens na tela.
- A sincronização antiga usa apenas a conta do Escritório, limita chats/mensagens e não grava setor/instância em todos os registros. Hoje, 806 de 819 conversas do Escritório e todas as 369 do Comercial são registros legados sem instância.
- Há mensagens antigas de grupo sem autor: 1.220 recebidas não possuem nome ou identificador do participante. As mensagens novas já têm campos próprios, mas precisam de resolução e reparo.
- Em Comunicação, todas as 16 mensagens possuem autor, porém a tela resolve perfis em vários pontos, não mostra cargo/setor e faz consultas repetidas. Existem autores sem perfil disponível, causando fallback genérico.

## Implementação

### 1. Backup e identidade canônica Z-API

- Copiar todos os arquivos afetados para backup datado.
- Criar uma chave canônica por `instância + setor + chat_id oficial`, preservando telefone, LID, ID de grupo e valores originais em campos separados.
- Parar de inferir tipo pelo tamanho do número; usar `isGroup`, sufixos oficiais e campos de chat/participante retornados pela Z-API.
- Rejeitar instâncias desconhecidas em vez de direcioná-las ao Escritório.

### 2. Reparo seguro do histórico

- Criar rotina administrativa idempotente que localiza registros equivalentes por instância, chat ID, LID e telefone normalizado.
- Mover somente o vínculo das mensagens para a conversa canônica, preservando IDs, conteúdo, datas, mídias e auditoria.
- Não excluir conversas: duplicatas reparadas serão marcadas como mescladas/ocultas e manterão referência à conversa principal.
- Preencher setor e instância ausentes somente quando a origem puder ser comprovada; casos ambíguos ficam sinalizados para revisão.

### 3. Histórico rápido e completo

- Substituir o limite fixo por paginação por cursor: abrir imediatamente as mensagens recentes e carregar automaticamente blocos anteriores até completar o histórico.
- Corrigir a sincronização incremental para as duas instâncias, com paginação da Z-API e retomada pelo último ID/data conhecidos.
- Adicionar índices para a chave canônica, conversa/data e resolução de LID, sem alterar ou apagar históricos.

### 4. Grupos, participantes e autores

- Consultar nome, foto e participantes pelo ID oficial do grupo e atualizar automaticamente quando mudarem.
- Adicionar a ação administrativa **Reparar identificação dos grupos** com relatório de corrigidos, pendentes e erros.
- Resolver o remetente por contato salvo, nome da Z-API, cadastro interno e, por último, número formatado.
- Mostrar nome, foto ou iniciais e cor estável por participante; mensagens do Escritório exibem “Você” ou atendente.
- Reparar mensagens antigas quando os dados do webhook ou participantes permitirem identificação segura; não inventar autores.

### 5. Tempo real e separação das contas

- Manter canais por setor, instância e conversa; atualizar mensagens, lista, horário e não lidas sem recarregar.
- Reforçar reconexão e recuperação incremental, mantendo **Sincronizar** apenas como contingência.
- Deduplicar pelo ID da mensagem dentro da instância correta e registrar tempos Z-API → webhook → banco → tela.
- Garantir que Escritório e Comercial nunca compartilhem conversas, grupos, contatos, mensagens ou histórico.

### 6. Comunicação > Mensagens

- Centralizar a resolução de perfis por `sender_id`, com cache único para histórico e tempo real.
- Mostrar nome, foto/iniciais, cargo/setor, data e horário em todas as mensagens.
- Diferenciar mensagens próprias e da equipe, corrigir respostas citadas, não lidas e atualização em tempo real.
- Reparar autores antigos somente por vínculo comprovado em perfil/auditoria; usar um rótulo claro para conta removida quando não houver perfil recuperável.
- Paginar conversas longas e eliminar consultas repetidas de contadores.

## Validação

- Testes automatizados para identidade canônica, LID, grupos, deduplicação, paginação, separação de instâncias e autores.
- Conferência no banco antes/depois: nenhuma mensagem removida, nenhuma duplicata criada e totais preservados.
- Teste visual em computador e celular dos dois WhatsApps e de Comunicação > Mensagens.
- Evidências com contato individual, grupo, conversa numérica reparada, histórico antigo, autor de grupo e autor interno.
- Medição real de latência dependerá de uma nova mensagem recebida; nenhuma mensagem externa será enviada sem destino controlado.

## Publicação

- Não publicar. Alterações de funções necessárias à validação ao vivo também ficarão sem atualização até autorização específica.  
Antes de executar qualquer reparo, faça backup completo do banco e rode a rotina em modo `dry-run`. Não mescle conversas por aproximação, tamanho do número ou coincidência parcial. Um LID somente poderá ser relacionado a telefone ou contato mediante confirmação da Z-API ou vínculo técnico comprovado. As 89 conversas vazias devem ser investigadas individualmente e não consideradas automaticamente duplicadas. Apresente o relatório da simulação para aprovação antes de modificar os dados. A validação do webhook deverá ocorrer primeiro em ambiente de homologação, sem envio para clientes reais.