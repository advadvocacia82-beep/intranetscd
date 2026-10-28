# Jurídico → Sentenças

## Objetivo
Criar o submenu solicitado, integrado aos cadastros reais da intranet, sem substituir o Banco de Decisões Favoráveis nem alterar os demais módulos. Nenhuma publicação será feita sem autorização específica.

## 1. Cadastro e painel
- Adicionar Sentenças ao menu Jurídico e ao controle administrativo de visibilidade.
- Criar os oito indicadores clicáveis, tabela e filtros descritos no documento enviado.
- Permitir buscar e selecionar processo existente, preenchendo cliente, tribunal, área e responsável quando esses dados estiverem disponíveis. Campos ausentes continuam vazios para conferência; nenhum cliente ou processo será criado automaticamente.
- Incluir todos os campos de identificação, decisão e valores e as sete classificações de resultado solicitadas.
- Organizar os detalhes nas seis abas: Dados da Sentença, Documento Original, Análise com IA, Prazos e Recursos, Cumprimento de Sentença e Histórico e Providências.

## 2. Documentos e análise jurídica
- Anexar PDF, DOCX e imagens, com data, autor e organização por cliente/processo; preservar o original e permitir anexos complementares, visualização e download. DOCX terá visualização do conteúdo, mantendo o arquivo original disponível para download.
- Reutilizar recursos existentes de extração de texto e OCR para documentos digitalizados, sem analisar somente nome ou descrição do arquivo.
- Produzir as nove seções de análise solicitadas, com referências aos trechos e páginas disponíveis; declarar quando não for possível extrair ou verificar uma informação.
- Manter a análise separada do documento original, editável e sujeita à revisão do advogado; salvar versões e permitir impressão/exportação em PDF.
- Tratar falhas de leitura, indisponibilidade e limites da IA sem deixar a tela presa ou apresentar uma análise inventada.
- A leitura existente tem limites de páginas e tamanho para OCR; detectar documentos parcialmente lidos e impedir análise apresentada como integral. Ampliar por processamento em partes quando necessário, mantendo indicação das páginas efetivamente analisadas.

## 3. Prazos, recursos e cumprimento
- Cadastrar intimação, recurso, prazo aplicável, vencimento conferido, responsável, status, protocolo e comprovante.
- Não presumir 15 dias nem apresentar cálculo definitivo sem legislação e calendário suficientes. Registrar fundamento e conferência do advogado; quando faltar calendário confiável, exigir vencimento confirmado manualmente.
- Vincular prazo e compromisso aos controles existentes mediante confirmação, com identificador de origem para evitar duplicidade; manter tarefas e prazos separados.
- Acompanhar trânsito em julgado, cumprimento, processo vinculado, valores, recebimentos e saldo. Saldo será derivado dos valores conferidos, sem movimentar o financeiro automaticamente.
- Permitir vincular recebimentos financeiros existentes somente após confirmação e checagem das permissões financeiras, sem criar cobrança ou pagamento.

## 4. Integrações e alertas
- Disponibilizar consulta das sentenças a partir do cliente e do processo vinculado, preservando suas telas atuais.
- Integrar consulta documental sem duplicar arquivos nem tornar documentos restritos visíveis na biblioteca geral.
- Permitir criar/vincular providências às tarefas existentes, com confirmação e prevenção de duplicidade.
- Usar notificações internas para análise pendente, prazo próximo/vencido e cumprimento pendente, direcionadas ao responsável autorizado e sem repetição indevida. Não enviar WhatsApp durante testes.
- Verificar a exibição efetiva das notificações: o verificador de prazos existente não comprova entrega de avisos. Implementar o fluxo necessário somente para Sentenças, sem alterar as automações de outros módulos.

## 5. Segurança e preservação
**Ponto identificado:** as permissões atuais de processos e bibliotecas não distinguem adequadamente cada processo restrito. Copiar essas permissões daria acesso mais amplo que o solicitado.

- Aplicar autorização própria às sentenças: administrador e responsáveis autorizados; processos restritos exigem concessão explícita, sem acesso automático por aprovação na intranet.
- Enquanto não houver confirmação de que o processo pode ser compartilhado, adotar acesso restrito. A identificação de responsável ADVBox precisa ser ligada ao usuário real antes de conceder acesso.
- Proteger anexos com a mesma autorização da sentença, inclusive download e análise no servidor. Reutilizar o armazenamento privado existente apenas se as políticas puderem isolar os novos arquivos sem afetar os antigos; caso contrário, criar armazenamento privado exclusivo usando o mesmo serviço.
- Registrar autor, alterações e histórico no servidor; aplicar restrições também às consultas, notificações e vínculos.
- Fazer alterações apenas aditivas, com verificação dos dados e recuperação antes de aplicar; não excluir documentos, processos ou registros financeiros.

## Detalhes técnicos
- Reutilizar React, os componentes visuais e controles de data da intranet; consultas com os padrões existentes de cache e tratamento de erros.
- Referenciar identificadores existentes de clientes/processos ADVBox e processos locais, com origem explícita para não confundir IDs entre sistemas.
- Os controles atuais de tarefas e prazos referenciam processos locais por UUID; adicionar vínculos opcionais com Sentenças/ADVBox e chave única de origem, sem criar processo local duplicado. Usar operação atômica para registrar a integração e o vínculo.
- Criar apenas estruturas necessárias para sentenças, anexos, versões de análise, recursos, providências, histórico e autorização. Habilitar RLS e conceder somente os acessos necessários na mesma alteração.
- Centralizar autorização da sentença no servidor e reutilizá-la em anexos, análise e integrações; não confiar em permissões somente na tela.
- Reutilizar os serviços de documentos, IA, agenda, tarefas e notificações após validar seus contratos. Novos serviços de IA permanecem no servidor, sem expor chaves.
- Registrar decisões estruturais nas regras de arquitetura do projeto.

## Validação antes da entrega
- Testar regras de autorização, prazo sem valor presumido, saldo, confirmação financeira e deduplicação das integrações.
- Testar no navegador cadastro, edição, busca, seleção de processo real, preenchimento automático, upload/download e leitura persistida.
- Verificar análise com documento real autorizado, citando trechos, edição e exportação PDF; PDFs digitalizados exigem teste de OCR.
- Verificar acesso como administrador, responsável e usuário não autorizado, inclusive tentativa direta de baixar arquivo restrito.
- Conferir telas de computador, tablet e celular, alertas internos e preservação dos demais módulos.
- Usar registros de validação claramente identificados e privados, sem dados fictícios na lista de produção, sem criar cobranças e sem publicar para a equipe.

## Entrega
Menu funcional na prévia, com resultados e limitações dos testes informados. A implementação começa após aprovação deste plano; publicação depende de autorização separada.