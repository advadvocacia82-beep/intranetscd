## Plano: Corrigir Dados do Relatório Semanal de Prazos

### Problema

A edge function `send-weekly-prazos-report` usa a URL errada da ADVBOX (`https://api.advbox.com.br/v2/lawsuits`), que não resolve no DNS do edge runtime. A URL correta, usada pelo proxy que funciona, é `https://app.advbox.com.br/api/v1/lawsuits`.

Os logs confirmam:

```
ADVBOX fetch error: TypeError: dns error: failed to lookup address information
Fetched 0 lawsuits from ADVBOX
```

### Solução

#### 1. Corrigir URL e paginação na edge function

Arquivo: `supabase/functions/send-weekly-prazos-report/index.ts`

- Trocar `https://api.advbox.com.br/v2/lawsuits` por `https://app.advbox.com.br/api/v1/lawsuits`
- Ajustar paginação para usar `limit` e `offset` (padrão da API v1), em vez de `page` e `per_page`
- Usar `limit=500` e iterar com offset, igual ao `useAdvboxAllLawsuits` do frontend
- Manter a mesma lógica de classificação (atrasado/pendente/a_cumprir) e formatação da mensagem

#### 2. Redeployar a function

- Deploy automático após edição

### Arquivos


| Arquivo                                                 | Mudança                                     |
| ------------------------------------------------------- | ------------------------------------------- |
| `supabase/functions/send-weekly-prazos-report/index.ts` | Corrigir URL base e parâmetros de paginação |
