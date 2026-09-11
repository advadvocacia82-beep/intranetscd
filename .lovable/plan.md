# Links públicos de Formulários e conversões do RotaDoc

## Resultado esperado
- Todos os links de formulários serão gerados com `https://intranetscd.lovable.app`, mantendo os tokens e respostas existentes.
- `/f/{token}` continuará público, sem menu interno e sem exigir login.
- PDF → Word terá modos distintos de cópia fiel e texto editável, sem deslocar artificialmente cabeçalho, corpo e rodapé.
- Word → PDF preservará páginas e elementos visuais sem substituir o original, com aviso sobre assinaturas digitais.
- O download sempre apontará para a conversão concluída mais recente.

## Implementação
1. Centralizar a URL pública em `VITE_PUBLIC_APP_URL`, normalizar domínio/caminho e impedir que Preview seja usado como fallback para formulários.
2. Aplicar a URL canônica a Copiar link, QR Code, Visualizar e Compartilhar; manter `token_publico` intocado.
3. Confirmar que a rota pública permanece fora da proteção da intranet e adicionar redirecionamento no navegador quando a própria aplicação for aberta em um host `id-preview`.
4. Corrigir PDF → Word:
   - Cópia fiel: uma página original por página Word, sem margens extras.
   - Editável: separar cabeçalho, corpo e rodapé por coordenadas; manter ordem e espaçamento; usar OCR apenas quando não houver texto.
5. Corrigir Word → PDF preservando o desenho integral das páginas e texto pesquisável. Como o projeto é executado no navegador e não possui servidor persistente, LibreOffice não pode ser executado diretamente pela aplicação; será usada a conversão local fiel existente, sem enviar documentos a terceiros.
6. Invalidar resultados antigos ao trocar arquivo, ferramenta ou configuração e vincular o botão de download somente ao identificador da última execução concluída.
7. Acrescentar avisos claros sobre arquivo original e possível perda de validade criptográfica de assinaturas após conversão.
8. Criar testes para domínio oficial, preservação de token, rota pública, cabeçalho/rodapé, paginação, cancelamento e último resultado.

## Validação
- Abrir o token informado em contexto sem login, desktop e celular, verificando que nenhum menu interno aparece.
- Executar testes, compilação automática e conversões com PDFs digitais, escaneados, com imagem/tabela/assinatura e várias páginas.
- Comparar visualmente os resultados página a página.
- A comparação específica de `PROCURACAO ALONSO.pdf` será concluída assim que o arquivo for anexado à conversa; ele ainda não está disponível no projeto.

## Segurança e publicação
- Nenhum token será recriado e nenhuma resposta será alterada ou apagada.
- Nenhum documento será enviado a serviço externo.
- Nenhum deploy ou publicação será realizado sem autorização explícita.
