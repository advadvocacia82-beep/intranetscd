# Formulários de Captação de Clientes

Novo submenu **Documentos → Formulários**, com link público para o cliente preencher pelo celular e uma central interna para acompanhar as respostas.

## Tela interna (3 abas)

**1. Formulários**
- Lista em cartões com nome, área, status (ativo/inativo) e nº de respostas.
- Ações: criar, editar, visualizar, ativar/desativar, copiar link público, gerar QR Code (download PNG).
- Editor de perguntas: adicionar, excluir, arrastar para reordenar, marcar obrigatória, escolher tipo (texto, texto longo, CPF, data, telefone, cidade, escolha única, múltipla, sim/não, anexo).
- Perguntas condicionais: aparecem só quando a área/assunto escolhido corresponde.

**2. Respostas recebidas**
- Tabela com cliente, área, data, status e nº de documentos; filtros por status e área; busca por nome/CPF.
- Ao abrir uma resposta: todos os dados respondidos, lista de documentos com pré-visualização, andamento (histórico de mudanças de status) e campo de observações internas.
- Status: Novo, Em análise, Documentação incompleta, Aprovado, Convertido em cliente, Arquivado.

**3. Configurações**
- Texto do consentimento LGPD, formatos de arquivo permitidos, tamanho máximo por arquivo e mensagem final exibida após o envio.

## Modelos criados de início
Geral, Previdenciário, Bancário, Família, Trabalhista.

O **Geral** pede: nome, CPF, nascimento, telefone, cidade, assunto, resumo do caso, parte contrária, se já existe processo, prazo ou audiência, e anexos (fotografar pelo celular ou enviar imagens/PDF).

Os demais modelos herdam o Geral e acrescentam perguntas da área (ex.: previdenciário — benefício pretendido, NIT, tempo de contribuição; bancário — banco, contrato, parcelas; família — cônjuge, filhos, alimentos; trabalhista — empregador, período, função, verbas).

## Página pública
Rota separada do sistema, aberta apenas por link com código longo e aleatório. Mostra o consentimento LGPD antes de tudo, valida campos obrigatórios, aceita câmera do celular e mostra a mensagem final ao concluir. Formulário desativado ou link inválido mostra aviso, sem vazar dados.

## Envio ao Drive (sempre manual)
Nada vai para o Google Drive no momento do envio. Na análise da resposta há o botão **Salvar documentos no Drive**, que abre um passo a passo:
1. busca clientes por CPF ou nome;
2. lista os possíveis clientes encontrados (ou avisa que não existe, com opção de cancelar ou seguir para o cadastro);
3. pede confirmação do cliente;
4. mostra a pasta do cliente e permite escolher a pasta de destino existente;
5. envia somente os documentos marcados.

Nunca cria pasta, nunca move arquivo, nunca vincula cliente sozinho. Arquivo já enviado antes é bloqueado como duplicado. Cada envio registra usuário, data, cliente, pasta e arquivos.

## Segurança
- Documentos ficam em área privada do armazenamento; nenhum acesso público — a visualização interna usa link temporário.
- Link público não permite ler respostas nem listar arquivos; só enviar.
- Tipos e tamanhos validados no envio e no servidor.
- Consentimento registrado com data e origem do envio.
- Acesso interno restrito a usuários aprovados da intranet.

## Detalhes técnicos
- Tabelas novas (`form_formularios`, `form_campos`, `form_respostas`, `form_resposta_arquivos`, `form_resposta_eventos`, `form_config`, `form_drive_envios`), com GRANT + RLS: leitura/escrita só para usuários aprovados; nada para `anon`.
- Bucket privado `formularios-captacao`; leitura interna via URL assinada.
- Edge function `formulario-publico` (`verify_jwt = false`): resolve o formulário pelo token público, valida campos/consentimento, valida MIME e tamanho, grava a resposta com status Novo e sobe os arquivos com service role. Retorna apenas a mensagem final.
- Envio ao Drive reutiliza `google-drive-proxy` (listar pastas) e `google-drive-upload`; busca de cliente reutiliza a RPC de busca já existente.
- Frontend: `src/pages/documentos/formularios/` (layout com abas + Formulários, Respostas, Configurações, Editor), página pública `src/pages/publico/FormularioPublico.tsx` em rota fora do layout autenticado, hooks em `src/hooks/useFormularios.ts`, item no `AppSidebar` e rotas no `App.tsx`.
- Testes (Vitest): validação de campos obrigatórios/condicionais, validação de tipo e tamanho de arquivo, transições de status e regra anti-duplicação do envio ao Drive.
- Sem publicar e sem deploy: aviso ao final de que a parte de servidor só entra em vigor com sua autorização.
