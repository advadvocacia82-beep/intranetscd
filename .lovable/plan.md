

## Plano: Refatorar Resumo Técnico com Input CNJ Direto

### O que muda

A página atual (`/juridico/resumo`) usa um Select com processos do ADVBOX. O usuário quer um **input de texto para digitar o número CNJ diretamente**, com validação de formato, busca via `consulta-tribunal` (mesma API do Andamentos), e geração do resumo via IA.

### Alterações

#### 1. Refatorar `src/pages/juridico/ResumoTecnico.tsx`

Substituir o Select do ADVBOX por:

- **Input de texto** para digitar o número CNJ
- **Validação de formato CNJ** usando regex (`/^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/`)
- **Botão "Buscar Processo"** que consulta `consulta-tribunal` e mostra info do processo (tribunal, classe, assuntos)
- **Botão "Gerar Resumo Técnico"** habilitado somente após busca com movimentações
- Fluxo em 2 etapas: buscar → gerar resumo
- Console.log das respostas da API para debug
- Tratamento de erro detalhado com mensagens amigáveis
- Remover dependência do `useAdvboxAllLawsuits`

Fluxo:
1. Usuário digita CNJ → valida formato
2. Clica "Buscar Processo" → chama `consulta-tribunal` → exibe info do processo e conta de movimentações
3. Clica "Gerar Resumo" → formata movimentações → envia ao `ai-legal` com `type: "resumo-tecnico"`
4. Exibe resultado com `MarkdownRenderer`, botão copiar, scroll automático

#### 2. Nenhuma alteração nos outros arquivos

- Rota `/juridico/resumo` já existe em `App.tsx`
- Item no menu lateral já existe em `AppSidebar.tsx`
- Prompt `resumo-tecnico` já existe em `ai-legal`
- Edge function `consulta-tribunal` já funciona

### Arquivo modificado

| Arquivo | Ação |
|---------|------|
| `src/pages/juridico/ResumoTecnico.tsx` | Refatorar: input CNJ, validação, busca em 2 etapas |

