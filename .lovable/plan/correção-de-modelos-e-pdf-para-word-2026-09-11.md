# Correção de Modelos e PDF para Word

## Objetivo
Corrigir as duas causas confirmadas sem alterar arquivos originais, sem serviço externo e sem publicar.

## Modelos
- Manter o carregamento único já existente e adicionar uma camada de resolução memoizada por contexto, evitando recalcular a mesma variável repetida dezenas de vezes.
- Instrumentar o fluxo para medir carregamento e preenchimento, sem registrar dados pessoais.
- Dar compatibilidade segura aos marcadores legados `{{...}}` durante a transição.
- Criar migração aditiva e idempotente que versiona antes de alterar, converte apenas marcadores reconhecidos para `[[...]]` e corrige o modelo `5105a3bf-6b11-4939-bfd6-b9a48d1f92b5` sem apagar texto jurídico.
- Não criar um endpoint Express incompatível com o aplicativo atual; aproveitar o cache já existente e o processamento local, evitando uma nova superfície com dados pessoais.
- Preservar o HTML estrutural na cópia/cola e usar a mesma folha A4, cabeçalho, rodapé, margens e fontes na prévia e impressão.

## PDF para Word
- Tornar **Cópia fiel** o modo inicial e recomendado; cada página será inserida como imagem integral no Word.
- Manter **Word editável** como alternativa, sem OCR em PDF digital e com OCR apenas quando não existir camada de texto.
- Endurecer a conferência visual do modo editável, comparando todas as páginas do PDF com o Word re-renderizado e bloqueando qualquer resultado acima do limite seguro.
- Exibir exatamente: “Conversão editável não atingiu fidelidade suficiente. Utilize Cópia fiel”.
- Validar também número, tamanho e orientação das páginas da Cópia fiel.
- Manter o original intacto, usar nome `_convertido`, invalidar resultados antigos ao iniciar nova conversão e avisar sobre assinaturas digitais.

## Testes e validação
- Criar testes de cache/resolução única, marcadores legados, HTML e impressão dos modelos.
- Criar testes para os dois modos PDF→Word, OCR somente em escaneados, bloqueio de baixa fidelidade, páginas A4/paisagem e nomes de saída.
- Usar documentos semelhantes à procuração ausente, incluindo logo, cabeçalho, rodapé, tabelas, assinatura e várias páginas.
- Re-renderizar os DOCX para a validação técnica e produzir comparação lado a lado dos arquivos de teste.
- Executar testes direcionados, verificação de tipos e fluxo real no navegador.

## Segurança dos dados
- Backup já criado antes das alterações.
- Toda alteração no banco será por migração versionada, idempotente e restrita aos modelos auditados.
- Nenhum documento jurídico será enviado a serviço externo.
- Nenhuma publicação ou deploy será realizado.

## Limitação conhecida
O arquivo `PROCURACAO ALONSO.pdf` não está disponível no projeto nem no arquivo enviado. A validação será feita com documentos equivalentes; o teste exato permanece pendente até o PDF ser fornecido.
