

## Plano: Corrigir Timeline de Andamentos (DataJud)

### Causa Raiz

O bug esta na edge function `consulta-tribunal`. Na linha 86, o numero do processo e **stripped** (remove `.` e `-`) antes de enviar ao DataJud:

```javascript
numeroProcesso: numero_processo.replace(/[.\-]/g, ""),
// "1024125-41.2019.4.01.3700" → "10241254120194013700"
```

O DataJud usa Elasticsearch e o campo `numeroProcesso` armazena o numero **formatado**. O `match` query tokeniza de forma diferente o numero stripped vs o formatado, resultando em **zero hits**. Os logs confirmam: a funcao consulta o endpoint correto (`api_publica_trt1`) mas nao retorna movimentacoes.

### Correcoes

#### 1. Edge Function — Corrigir query DataJud

**Arquivo:** `supabase/functions/consulta-tribunal/index.ts`

- Enviar o numero CNJ **formatado** (sem strip) na query `match`
- Adicionar log do resultado (hits count) para debug
- Melhorar CORS headers com campos necessarios do Supabase client
- Adicionar fallback: tentar `match_phrase` se `match` retornar vazio

```javascript
// ANTES (bugado):
match: { numeroProcesso: numero_processo.replace(/[.\-]/g, "") }

// DEPOIS (correto):
match: { numeroProcesso: numero_processo }
```

#### 2. Frontend — Melhorar feedback e debug

**Arquivo:** `src/pages/juridico/Andamentos.tsx`

- Adicionar `console.log` temporario na resposta da consulta para debug
- Mostrar detalhes do erro quando DataJud falha (ex: status code, mensagem)
- Ao clicar "Atualizar", forcar nova consulta (ignorar cache do state)

#### 3. Edge Function — Fallback com numero limpo

Se a query com numero formatado retornar 0 hits, tentar novamente com o numero limpo (apenas digitos) como fallback, garantindo cobertura maxima.

### Arquivos Modificados

| Arquivo | Mudanca |
|---------|---------|
| `supabase/functions/consulta-tribunal/index.ts` | Fix query, add fallback, improve logs/CORS |
| `src/pages/juridico/Andamentos.tsx` | Melhor error feedback, debug logs |

