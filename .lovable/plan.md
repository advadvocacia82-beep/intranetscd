# Corrigir nomes do WhatsApp e acesso à intranet

## Objetivo
Corrigir identificadores numéricos/LID exibidos como nomes no WhatsApp Escritório e tornar login, cadastro e recuperação de senha confiáveis, com a nova tela premium aprovada.

## Implementação

### WhatsApp Escritório
- Impedir que IDs internos, LIDs e telefones sejam gravados como nomes de contatos.
- Manter o LID apenas no campo canônico próprio, sem tratá-lo como telefone real.
- Atualizar nomes somente quando a Z-API fornecer um nome textual confiável, preservando nomes válidos existentes.
- Fazer reparo aditivo dos registros já identificáveis, sem apagar ou unir conversas automaticamente e sem misturar setores/instâncias.

### Login, cadastro e recuperação
- Corrigir a criação de perfis para aceitar campos de data vazios e metadados do Google.
- Manter confirmação de e-mail e aprovação administrativa como etapas distintas e claramente explicadas.
- Adicionar reenvio da confirmação de cadastro e mensagens de erro orientativas.
- Tornar a busca do perfil resiliente a atraso de criação e ausência temporária do registro.
- Paginar a procura de usuários na recuperação de senha para não limitar o recurso aos primeiros 200 cadastros.
- Usar a URL pública canônica nos redirecionamentos de confirmação e recuperação.

### Design premium
- Substituir a tela dividida por uma composição centralizada e responsiva.
- Aplicar azul institucional, branco e dourado, com Sora nos títulos e Manrope no conteúdo.
- Preservar Google, e-mail/senha, cadastro em duas etapas, recuperação e aviso de aprovação.
- Garantir estados acessíveis de foco, carregamento, erro e sucesso em computador e celular.

## Segurança e validação
- Manter RLS, aprovação administrativa e separação entre WhatsApp Escritório e Comercial.
- Não enviar mensagens reais de WhatsApp durante os testes.
- Criar testes para qualidade de nomes, histórico/LID e fluxos principais de autenticação.
- Validar login, cadastro, recuperação e responsividade no navegador.
- Não publicar a aplicação sem autorização explícita.

## Detalhes técnicos
- Alterações principais em `Auth.tsx`, hooks de autenticação/perfil e funções Z-API/recuperação.
- Migração exclusivamente aditiva para robustez do gatilho de perfil e reparo seguro de nomes conhecidos.
- Backup existente em `.backups/auth-whatsapp-names-20260911/`; caso a migração falhe, nenhum dado será alterado parcialmente.
