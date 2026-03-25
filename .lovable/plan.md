## Plano: Aprofundar Prompt do Resumo Técnico

### Alterações

#### 1. Edge Function — Substituir prompt `resumo-tecnico`

**Arquivo:** `supabase/functions/ai-legal/index.ts` (linhas 88-104)

Substituir o prompt atual (genérico, 6 seções simples) pelo prompt avançado com 7 seções estratégicas e regras anti-genericidade. O novo prompt instrui a IA a interpretar juridicamente cada fase, analisar riscos, sugerir estratégias práticas e incluir observações de prática forense.

#### 2. Frontend — Melhorar loading message e título do resultado

**Arquivo:** `src/pages/juridico/ResumoTecnico.tsx`

- Alterar mensagem de loading: "Gerando análise jurídica avançada..."
- Alterar título do resultado: "Análise Jurídica Avançada"
- Alterar label do botão: "Gerar Análise Jurídica"
- Adicionar log do resumo gerado: `console.log("Resumo gerado:", resumo)`
- Melhorar espaçamento do MarkdownRenderer com classes adicionais

### Arquivos


| Arquivo                                | Ação                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------- |
| `supabase/functions/ai-legal/index.ts` | Substituir prompt `resumo-tecnico`                                                           |
| `src/pages/juridico/ResumoTecnico.tsx` | Atualizar labels, loading e espaçamento faz um prompt para resumo detalhado sobre o processo |
