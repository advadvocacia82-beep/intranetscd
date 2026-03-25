## Plano: Evolução para Resumo Técnico Estratégico + Roteiro de Audiência

### Resumo

Expandir o módulo Resumo Técnico para gerar análise estratégica completa com 11 seções, incluindo roteiro de audiência, alegações finais e análise de prescrição. Requer atualização do prompt na edge function e expansão do frontend com novo layout e botão de PDF.  
 submenu resumo tecnico detalhado e estrategico com anáise estrategiaca para eu como advogada consiga ganhar a causa e tambem esse menu deve gerar roteiro de audiencia de instrução civel ou criminal, com perguntas para as partes envolvidas, terceiros interessados, para testemunhas da parte autora e da parte requerida, comperguntas para testemunhas de acusação e de defesa, com perguntas no interrogatório do acusado, pedido de diligências ou periciais se houver necessidade,  alegações finais orais e tambem em forma de memoriais de forma fundamentada, inclusive alegações de prescrição em abistrato ou retroativa caso seja constatado.

### Alterações

#### 1. Edge Function — Novo prompt `resumo-estrategico`

**Arquivo:** `supabase/functions/ai-legal/index.ts`

Adicionar novo tipo `resumo-estrategico` no `systemPrompts` com o prompt completo de 11 seções fornecido pelo usuário (Identificação, Análise Jurídica, Leitura Estratégica dos Andamentos, Situação Atual, Estratégia para Êxito, Análise de Risco, Roteiro de Audiência, Diligências e Provas, Alegações Finais, Análise de Prescrição Criminal, Observações Estratégicas Finais). Manter o prompt `resumo-tecnico` existente como fallback.

Usar modelo `google/gemini-2.5-pro` para este tipo específico, dado a complexidade e extensão da análise requerida (o gemini-3-flash-preview pode truncar respostas longas).

#### 2. Frontend — Refatorar página com novo fluxo

**Arquivo:** `src/pages/juridico/ResumoTecnico.tsx`

- Alterar `type` enviado ao `ai-legal` de `"resumo-tecnico"` para `"resumo-estrategico"`
- Atualizar título da página: "Resumo Técnico Estratégico"
- Atualizar descrição: mencionar roteiro de audiência e análise estratégica
- Alterar botão: "Gerar Análise Estratégica Completa"
- Alterar loading: "Gerando análise estratégica e roteiro de audiência..."
- Alterar título do resultado: "Análise Estratégica + Roteiro de Audiência"
- Adicionar botão **"Gerar PDF"** ao lado do botão "Copiar" (usa `window.print()` com CSS `@media print`)
- Melhorar espaçamento do MarkdownRenderer para as 11 seções (h2/h3 margins, listas)
- Manter logs de debug

### Arquivos


| Arquivo                                | Ação                                                |
| -------------------------------------- | --------------------------------------------------- |
| `supabase/functions/ai-legal/index.ts` | Adicionar prompt `resumo-estrategico` com 11 seções |
| `src/pages/juridico/ResumoTecnico.tsx` | Atualizar type, labels, adicionar botão PDF         |
