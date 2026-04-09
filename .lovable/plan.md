

## Plano: Sincronizar KPI "Prazos" da Dashboard com Menu Prazos

### Problema
O KPI "Prazos Pendentes" na Dashboard usa uma lógica simplificada que apenas exclui processos concluídos. Já o menu Prazos classifica cada processo em 3 categorias: **pendente**, **atrasado** e **a_cumprir** usando a função `parseLawsuit`. Os números não batem.

### Solução
Extrair a função `parseLawsuit` do arquivo `Prazos.tsx` para um utilitário compartilhado e reutilizá-la na Dashboard, garantindo que os números sejam idênticos.

### Etapas

**1. Extrair `parseLawsuit` para arquivo compartilhado**
- Criar `src/lib/prazo-utils.ts` com a interface `LawsuitPrazo` e a função `parseLawsuit` (exatamente a mesma lógica do Prazos.tsx)

**2. Atualizar `src/pages/juridico/Prazos.tsx`**
- Importar `parseLawsuit` e `LawsuitPrazo` de `@/lib/prazo-utils` em vez de definir localmente

**3. Atualizar `src/pages/Dashboard.tsx`**
- Importar `parseLawsuit` de `@/lib/prazo-utils`
- Substituir o `useMemo` de `prazosProximos` para usar `parseLawsuit` em cada lawsuit
- Calcular separadamente: `pendentes`, `atrasados` e `aCumprir`
- Atualizar o KpiCard para mostrar o total de pendentes + atrasados com subtitle detalhado: ex. "1757 pendentes · 93 atrasados"

### Arquivos

| Arquivo | Mudança |
|---|---|
| `src/lib/prazo-utils.ts` | Novo — função `parseLawsuit` + tipo `LawsuitPrazo` |
| `src/pages/juridico/Prazos.tsx` | Importar de `prazo-utils` em vez de definir local |
| `src/pages/Dashboard.tsx` | Usar `parseLawsuit` para KPI de prazos |

### Resultado
Os números de prazos na Dashboard serão idênticos aos do menu Prazos.

