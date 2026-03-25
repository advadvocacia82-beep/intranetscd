

## Plano: Criar Submenu "Resumo Técnico do Processo"

### Resumo

Novo submenu em Jurídico que permite selecionar um processo do ADVBOX e gerar um resumo técnico via IA usando o edge function `ai-legal` já existente.

### Implementação

#### 1. Nova página `src/pages/juridico/ResumoTecnico.tsx`

- Select/combobox listando processos do ADVBOX (`useAdvboxAllLawsuits`)
- Botão "Gerar Resumo Técnico" que:
  1. Busca movimentações do processo selecionado via `consulta-tribunal` edge function (ou `useAdvboxHistory`/`useAdvboxMovements`)
  2. Formata as movimentações como texto
  3. Envia ao `ai-legal` com `type: "resumo-tecnico"` e o conteúdo formatado
  4. Renderiza resultado com `MarkdownRenderer`
- Botão "Copiar" (clipboard API)
- Botão "Gerar PDF" (placeholder)
- Loading state com `LoadingAI`
- Tratamento de erro e estado vazio

#### 2. Novo system prompt no edge function `supabase/functions/ai-legal/index.ts`

Adicionar entrada `"resumo-tecnico"` no `systemPrompts` com o prompt jurídico especificado pelo usuário (identificação, síntese, andamentos relevantes, situação atual, pontos de atenção, sugestão estratégica).

#### 3. Rota em `src/App.tsx`

- Importar `ResumoTecnico`
- Adicionar `<Route path="/juridico/resumo" element={<ResumoTecnico />} />`

#### 4. Menu lateral em `src/components/layout/AppSidebar.tsx`

- Adicionar `{ label: "Resumo Técnico", path: "/juridico/resumo" }` nos children do grupo Jurídico

### Arquivos

| Arquivo | Ação |
|---------|------|
| `src/pages/juridico/ResumoTecnico.tsx` | Criar |
| `supabase/functions/ai-legal/index.ts` | Adicionar prompt "resumo-tecnico" |
| `src/App.tsx` | Adicionar rota |
| `src/components/layout/AppSidebar.tsx` | Adicionar item no menu |

