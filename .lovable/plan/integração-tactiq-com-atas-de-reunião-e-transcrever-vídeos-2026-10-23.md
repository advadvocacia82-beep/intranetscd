# Integração Tactiq com Atas de Reunião e Transcrever Vídeos

## O que a documentação oficial do Tactiq confirma

- O servidor `https://mcp.tactiq.io` é remoto. O login é feito por OAuth no navegador. **Não existe chave de API fixa.**
- O que dá para ler depende do plano Tactiq da conta conectada:
  - **Free/Pro:** só buscar e listar reuniões (título, data, participantes).
  - **Team ou superior:** detalhes, resumos e **transcrição completa**.
- Por isso, só é possível importar o texto do histórico antigo se a conta conectada tiver plano Team ou superior. A primeira etapa vai verificar isso e mostrar o resultado na tela.

## Como vai funcionar na Intranet publicada (não só no chat)

A Intranet funciona como um "cliente MCP" próprio, pelo servidor dela:

1. Em **Atas de Reunião**, o botão **"Conectar Tactiq"** abre a tela oficial de login do Tactiq. A pessoa autoriza e volta para a Intranet. uma vez conectado o login fica global para todos os usuarios 
2. O acesso devolvido pelo Tactiq fica guardado só no backend, protegido, por usuário. Ele nunca vai para o navegador e é renovado automaticamente.
3. Uma função no servidor conversa com `mcp.tactiq.io` para listar reuniões, buscar e baixar transcrições.
4. **Plano B, se o Tactiq recusar clientes externos ou o plano não liberar a transcrição:** importação manual segura. A pessoa exporta do Tactiq (TXT, DOCX ou PDF) e envia o arquivo em "Importar do Tactiq". O resultado final é o mesmo, sem duplicar nada.

## 1. Atas de Reunião (menu que já existe, mesmo visual)

- Nova aba **"Tactiq"** ao lado da Central de reuniões do Drive.
- **Importar histórico:** percorre todas as reuniões página por página e grava cada uma com o ID do Tactiq. Se rodar de novo, atualiza a reunião em vez de criar outra, então não há duplicação.
- **Sincronização automática a cada hora**, igual à do Drive, para as contas conectadas, com botão manual de atualizar.
- O texto original do Tactiq fica guardado e **nunca é alterado**. As edições ficam na ata.
- **Organização:** data, participantes, e vínculo opcional com cliente e processo, buscando nos clientes e processos que já existem (nunca cria cliente). Filtros por cliente, processo, data e participante, e busca no texto.
- **IA:** botão "Gerar ata" usa a função que já gera atas hoje e traz resumo, decisões e tarefas.
- Ver, editar, pesquisar e baixar em Word e PDF, reaproveitando a tela atual de atas.

## 2. Transcrever Vídeos (motor atual mantido)

- Envio, servidor de mídia, histórico e correção continuam como estão hoje.
- **Separar falas:** opção "Identificar participantes" que marca "Pessoa 1", "Pessoa 2"... quando o áudio permitir. A pessoa pode renomear cada uma.
- Os botões de copiar, baixar e salvar que já existem continuam iguais.
- Novo botão **"Transformar em ata"**: gera a ata com IA e envia para Atas de Reunião, ligada à transcrição de origem. A transcrição original continua no histórico.

## Segurança e acesso

- Só usuários aprovados acessam. Cada pessoa vê as reuniões que ela importou, e o administrador vê todas.
- Reuniões ligadas a clientes seguem as mesmas regras de acesso das atas atuais.
- Os acessos do Tactiq ficam numa tabela que o navegador não consegue ler. Botão "Desconectar" apaga esse acesso.
- Todas as importações ficam registradas: quem fez, quando, quantas reuniões entraram, quantas foram atualizadas e quantas deram erro.

## Ordem de execução

1. Testar a conexão real com o Tactiq e o plano da sua conta. **Esta etapa decide entre a conexão direta e o plano B.**
2. Conectar o Tactiq e importar o histórico.
3. Sincronização a cada hora, filtros e vínculos.
4. Melhorias no Transcrever Vídeos: separar falas e "Transformar em ata".
5. Testar na prévia com reuniões reais. Só publicar com sua autorização.

## Detalhes técnicos

- Tabelas novas (só acrescentadas, com RLS e GRANT):
  - `tactiq_connections`: tokens, acesso só pelo servidor.
  - `tactiq_meetings`: id externo único, título, data, participantes, transcrição original, `cliente_advbox_id`, `processo`.
  - `tactiq_sync_runs`: registro de cada importação.
- Colunas opcionais em `atas_reuniao`: `origem = 'tactiq'`, `tactiq_meeting_id`, `transcricao_job_id`.
- Edge functions:
  - `tactiq-oauth`: OAuth 2.1 com PKCE e registro dinâmico de cliente.
  - `tactiq-sync`: cliente MCP Streamable HTTP chamando `tools/list` e as ferramentas de busca e transcrição. Paginação e upsert por id. Agendada por pg_cron de hora em hora.
- Os nomes das ferramentas MCP serão lidos de `tools/list` na etapa 1, sem nada fixo no código.
- Separação de falas: modelo de transcrição com diarização no servidor de mídia, ou IA no texto quando não houver diarização. Se não for confiável, aparece como "aproximada".