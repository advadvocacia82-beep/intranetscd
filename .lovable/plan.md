# Revisão Publicações DJE + reorganização do menu Jurídico

## Bug raiz "Failed to send a request to the Edge Function"

A função está deployada e responde **200 OK** com dados reais (testado via curl). O erro ocorre apenas no navegador porque o frontend força a região errada:

```ts
// src/pages/PublicacoesDJE.tsx
import { FunctionRegion } from "@supabase/supabase-js";
...
return supabase.functions.invoke("pje-publicacoes", {
  body: { action, ...body },
  region: FunctionRegion.SaEast1,   // ← força ?forceFunctionRegion=sa-east-1
});
```

A função foi deployada em **eu-central-1**, então o gateway responde com erro de roteamento → o SDK reporta "Failed to fetch / Failed to send a request to the Edge Function". Confirmado pelos network logs (`forceFunctionRegion=sa-east-1` em todas as requisições com `Failed to fetch`).

**Correção:** remover o import e o parâmetro `region` — deixar o Supabase rotear automaticamente para a região onde a função foi deployada.

## Outros ajustes na página DJE (revisão completa)

1. **Remover `region: FunctionRegion.SaEast1`** e o import `FunctionRegion`.
2. **Carregamento inicial mais leve**: hoje, ao abrir a página, dispara `buscarLocal` automaticamente que pode falhar e poluir o toast. Manter a chamada mas silenciar erros se for o primeiro carregamento (já está silent=true; reforçar para não exibir nada se erro).
3. **Padrão do filtro Tipo de Comunicação**: continuar `__all__` (já correto).
4. **Mensagem de erro DataJud melhor**: já implementado na revisão anterior (mostrar `errors[]`).
5. **Validação de OAB/Tribunal vazio**: hoje se o usuário limpa "Tribunal" o select fica em estado quebrado — garantir default `TJMA` e desabilitar botão "Buscar no DataJud" se não houver tribunal selecionado.
6. **Loading visual**: trocar mensagem "Nenhuma publicação encontrada" por skeleton quando `loading=true`.

## Reorganização do menu (sidebar)

### Jurídico — remover os submenus:
- Transações (`/juridico/transacoes`)
- Decisões Favoráveis (`/juridico/decisoes-favoraveis`)
- Resumo Técnico (interpretado como "Decisões Técnicas") (`/juridico/resumo`)
- Analytics (`/juridico/analytics`)
- Calculadora (`/juridico/calculadora`)

### Jurídico — mover **Aniversariantes** para Dashboards
- Remover de "Jurídico"
- Adicionar em "Dashboards" logo abaixo de "Principal"
- A rota `/juridico/aniversariantes` continua existindo no `App.tsx` (não quebra links antigos), mas o item de menu passa a aparecer só em Dashboards.

### Resultado final do submenu Jurídico:
1. Clientes
2. Processos
3. Andamentos
4. Publicações DJE
5. Prazos
6. Tarefas
7. Movimentações
8. INSS Administrativo
9. Implantação de Benefício
10. Viabilidade Jurídica

### Resultado final do submenu Dashboards:
1. Principal
2. Aniversariantes  *(novo)*
3. Comercial
4. Executivo

## Nota importante — não removo as páginas

As páginas (Transacoes, DecisoesFavoraveis, ResumoTecnico, Analytics, Calculadora) e suas rotas em `App.tsx` permanecem para não quebrar bookmarks/links externos e para o caso de você querer reativar pelo menu admin no futuro. Apenas removo a entrada de menu da sidebar.

## Arquivos afetados

- **Editar**: `src/pages/PublicacoesDJE.tsx` (remover region + ajustes UX).
- **Editar**: `src/components/layout/AppSidebar.tsx` (reorganizar Jurídico + Dashboards).

## Resultado esperado

- Botão "Buscar no DataJud" passa a funcionar normalmente, retornando publicações reais do TJMA/TRF1/TRT16.
- Sidebar Jurídico mais enxuto, focado no que é usado.
- Aniversariantes acessível direto pela aba Dashboards.
