# Transcrever Vídeos — arquivos longos de até 4 horas

## Situação atual (analisada)

- O navegador decodifica o arquivo **inteiro** em memória (áudio cru). Em 4 horas isso passa de 900 MB e trava a aba — é o limite real de hoje.
- O áudio é cortado em pedaços de 8 minutos, **sem sobreposição**, e enviado como WAV para a pasta privada `transcricoes-temp`, que aceita só 50 MB por arquivo.
- O processamento roda no servidor (fila encadeada) **uma parte por vez**, sem repetição só da parte que falhou e sem pausa.
- A tela mostra apenas um progresso geral e exige marcar "vídeo longo dividido em partes" e enviar até 3 arquivos manualmente.
- O texto só aparece quando **tudo** termina; não há lista de partes, nem cópia/download por parte.
- O histórico guarda apenas a transcrição final.

Tudo isso é aproveitado: a mesma tabela de trabalhos, a mesma pasta privada, o mesmo histórico, as mesmas instruções e a mesma organização final por IA continuam funcionando.

## O que será feito

**1. Envio de um único arquivo, até 4 horas e 2 GB**
- Limite da pasta privada elevado para 2 GB por arquivo.
- Envio retomável (protocolo de envio em blocos), com porcentagem, velocidade e tempo estimado; se a internet oscilar, o envio continua de onde parou.
- O arquivo nunca é carregado inteiro na memória — é lido em blocos direto do disco.

**2. Preparação e divisão automáticas**
- O áudio é extraído e comprimido no próprio computador, em partes de ~20 minutos com 5 segundos de sobreposição, usando um conversor que trabalha em fatias (sem encher a memória) dentro de um processo separado da tela.
- Cada parte comprimida (poucos MB) sobe para a pasta privada assim que fica pronta.
- Se o navegador não conseguir preparar o áudio, o arquivo original enviado é usado e a divisão é feita do mesmo jeito.

**3. Fila em segundo plano com partes independentes**
- Nova tabela de partes: posição, início/fim, sobreposição, status (aguardando, transcrevendo, concluída, erro), tentativas, erro e texto.
- O motor do servidor processa até 3 partes ao mesmo tempo, com limite de tentativas por parte; uma falha isolada reprocessa **somente** aquela parte.
- Cada invocação encadeia a seguinte antes de estourar o tempo, então nada expira. Fechar a página, atualizar ou perder conexão não interrompe nada.
- Estados novos: enviando arquivo, preparando áudio, dividindo, transcrevendo parte X de Y, transcrição parcial disponível, unificando, concluído, pausado, erro.

**4. Entrega progressiva**
- O texto da primeira parte aparece na tela assim que fica pronto e as seguintes vão sendo acrescentadas na ordem certa.
- Lista de partes com status individual, progresso, tempo estimado e botões para ver, copiar, baixar e tentar novamente cada parte.
- No fim, a sobreposição é removida automaticamente e é gerada a transcrição única organizada (mesma IA de hoje, com as instruções existentes).

**5. Qualidade**
- Reconhecimento de voz em português do Brasil, com orientação para preservar nomes, números, datas e termos jurídicos, identificar interlocutores quando possível, marcar `[inaudível]` e não inventar palavras. Horários opcionais seguem como hoje.

**6. Tela**
- Texto de orientação trocado por: “Envie um único vídeo ou áudio de até 4 horas. O sistema dividirá o arquivo automaticamente e entregará a transcrição por partes, conforme cada trecho for concluído.”
- Barra geral + progresso por parte, tempo estimado, botões Pausar, Continuar, Cancelar e Tentar novamente, e o aviso “Você pode sair desta página. O processamento continuará em segundo plano.”
- O Histórico passa a mostrar trabalhos em andamento e permite voltar a um trabalho para acompanhar/retomar.

## Detalhes técnicos

- Nova migração aditiva: tabela `transcricao_partes` (com RLS por usuário + GRANTs, escrita pelo serviço), colunas novas em `transcricao_jobs` (`arquivo_path`, `upload_bytes`, `pausado`, `concorrencia`, `overlap_segundos`, `fase`), índices por `job_id`/`status`. Nada é removido; a coluna `partes` (jsonb) continua preenchida para compatibilidade.
- Limite do bucket `transcricoes-temp` para 2 GB; envio via TUS resumável (`@supabase/supabase-js` + `tus-js-client`), estado do envio guardado em `localStorage` para retomada.
- Extração/segmentação com `@ffmpeg/ffmpeg` (wasm) em Web Worker, saída Opus/MP3 mono 16 kHz via `-f segment` com `-segment_time 1200` e sobreposição aplicada no corte; a rota atual (`decodeToMono16k`) permanece como reserva para arquivos curtos.
- `transcricao-worker` reescrito para consumir `transcricao_partes` com concorrência limitada, backoff por parte, `pausado`/`cancelado` respeitados, `EdgeRuntime.waitUntil` para encadear, e unificação final com remoção de sobreposição (`joinTranscripts` aprimorado por âncora de texto).
- `transcricao-pos-processar` e `transcricoes_historico` reaproveitados; histórico ganha `job_id` para preservar arquivo, progresso e partes.
- Testes de unidade para divisão com sobreposição, deduplicação e ordenação; validação no navegador em desktop e celular.

## Validação

Arquivos reais de 30 min, 1 h, 3 h e 4 h, conferindo: sem travar, sem expirar, processamento com a página fechada, partes aparecendo uma a uma, reprocessamento isolado, ordem correta, sem duplicação nas emendas e histórico completo.
