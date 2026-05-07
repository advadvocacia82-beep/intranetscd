## Problema identificado

A função `sync-advbox-financial` consulta o endpoint da ADVBox passando `date_due_end = hoje`. Como a maioria das despesas e receitas do ADVBox tem **vencimento futuro** (boletos, diárias agendadas, salários do mês), elas nunca entram na importação. Por isso o menu mostra só 4 despesas em maio.

Causas secundárias menores:
- O cron de 5 min sempre faz `force_restart: true`, então recomeça do offset 0 toda execução. Funciona, mas reprocessa tudo várias vezes (lento, custo de API).
- A paginação considera `hasMore = items.length >= PAGE_SIZE (500)`. Se a API ADVBox cortar por limite menor (ex.: 100), a importação para na primeira página silenciosamente.

## Mudanças propostas

### 1. Edge function `sync-advbox-financial`

- Ampliar a janela de busca para incluir o futuro:
  - `startDate` = hoje − `months` (como hoje)
  - `endDate` = hoje + `future_months` (default 24) para capturar boletos, diárias e salários agendados.
- Aceitar `future_months` no body (default 24) para flexibilidade.
- Detectar tamanho real de página no primeiro response (`items.length`) e usar isso como referência de `hasMore` (não confiar em PAGE_SIZE fixo).
- Manter PAGE_SIZE em URL como hoje (a ADVBox vai limitar se quiser); mais robusto é parar quando vier menos itens que o anterior **ou** quando vier 0.
- Adicionar logs claros: total recebido por página, offset, janela de datas.

### 2. Cron de 5 minutos

Trocar payload para incluir a janela futura e usar resume incremental:

```json
{ "months": 60, "future_months": 24, "cron": true, "force_restart": false }
```

`force_restart: false` permite que execuções de 5 min continuem do offset onde pararam (a função já tem auto-resume). Quando chega ao fim, marca `completed` e o próximo cron decide se reinicia (faremos um restart automático apenas a cada 1 hora, controlado dentro da função pelo `last_run_at` + status `completed`).

### 3. UI `AdvboxTransacoes.tsx`

- O botão "Sincronizar agora" passa a enviar `future_months: 24` também.
- Mostrar a janela de datas usada na última sync (ex.: "Janela: 07/05/2024 → 07/05/2028") no card de status, para o usuário entender o que está sendo importado.
- Manter o filtro de período local (Hoje / Mês / Ano / etc.) já existente.

## Resultado esperado

Após o primeiro sync:
- Todos os lançamentos do ADVBox com vencimento entre `hoje-60 meses` e `hoje+24 meses` ficam disponíveis no menu Transações.
- As 4 despesas atuais de maio/2026 sobem para o número real do ADVBox (provavelmente dezenas).
- Receitas futuras (honorários a vencer) também passam a aparecer no Contas a Receber e Fluxo de Caixa.

## Arquivos afetados

- `supabase/functions/sync-advbox-financial/index.ts` — ampliar janela, melhorar paginação, logs.
- `src/pages/advbox/AdvboxTransacoes.tsx` — incluir `future_months` no invoke + exibir janela.
- Cron job `advbox-financial-5min-sync` — atualizar body via `cron.schedule` (operação SQL).

Sem mudança de schema. Sem nova tabela.