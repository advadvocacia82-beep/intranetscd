
# Análise de Viabilidade Jurídica + Migração para Anthropic Claude

## Parte 1 — Novo Módulo "Viabilidade Jurídica"

Replica o módulo do projeto de referência (Remix of Intranet Egg Nunes 83), com IA Claude (primária) e Lovable AI Gemini (fallback).

### Páginas e rotas

- `/viabilidade` — Dashboard com KPIs (Total / Em Análise / Viáveis / Inviáveis / Pendentes), filtros (status, produto, busca), tabela dos últimos clientes, dialog de edição, histórico do cliente por CPF, e botão "Cadastrar no ADVBox".
- `/viabilidade/novo` — Formulário completo:
  - Dados do cliente (Nome, CPF mascarado, Data de Nascimento, Telefone mascarado, Email, Endereço com ViaCEP).
  - Campos ADVBox (Tipo de Pessoa, RG, Profissão, Estado Civil, Como Conheceu).
  - Tipo de Ação (combobox dinâmico, alimentado por produtos do ADVBox/CRM/Leads + padrões: Cível, Trabalhista, Previdenciário, Tributário).
  - Descrição do Caso (textarea).
  - **Gravação de áudio**: botão Microfone → MediaRecorder → envia base64 → edge function `voice-to-text` → texto inserido no campo Descrição.
  - Upload de documentos (vários arquivos) → bucket Storage `viabilidade-docs`.
  - Botão "Analisar Viabilidade com IA" com barra de progresso.
  - Exibe parecer renderizado em Markdown com badge de Recomendação (Viável / Inviável / Necessita Mais Dados).
  - Botão "Salvar Cliente" persiste tudo + parecer.

### Banco de dados (migration)

Tabela `viabilidade_clientes`:
- `id`, `created_by` (FK auth.users), `created_at`, `updated_at`
- `nome`, `cpf`, `data_nascimento`, `telefone`, `email`, `endereco`
- `tipo_pessoa`, `rg`, `profissao`, `estado_civil`, `como_conheceu`
- `tipo_acao`, `descricao_caso`, `titulo`
- `status` (pendente | em_analise | viavel | inviavel)
- `parecer_viabilidade`, `analise_realizada_em`, `modelo_usado`
- `documentos` (text[] de paths no storage), `observacoes`
- `advbox_customer_id` (para integração futura)

RLS: usuários autenticados podem ler/inserir/atualizar/deletar. Admin enxerga tudo.

Bucket Storage privado `viabilidade-docs` com policies por usuário.

Registro em `system_modules` para controle de visibilidade no sidebar (toggle pelo admin).

### Edge Functions

1. **`analyze-viability`** (NOVA)
   - Recebe dados do cliente + caso + modelo opcional.
   - Estratégia: Claude (`claude-sonnet-4-20250514`) primário → fallback Lovable AI (`google/gemini-2.5-pro`).
   - Retorna `{ parecer, recomendacao, titulo, modelo_usado }`.
   - Gera título curto via Lovable AI Gemini Flash Lite (sempre, é barato).

2. **`voice-to-text`** (NOVA)
   - Recebe áudio em base64.
   - Usa Lovable AI Gemini para transcrição multimodal (audio inline base64) — modelo `google/gemini-2.5-flash`.
   - Retorna `{ text }`.

### UI / Sidebar
- Adiciona item "Viabilidade Jurídica" no `AppSidebar.tsx` (ícone Search/Brain).
- Adiciona rotas em `App.tsx` dentro de `ProtectedRoute`.
- Hook `useViabilidade.ts` para CRUD.

## Parte 2 — Migração para Claude (Anthropic) com Fallback Lovable AI

Cria utilitário compartilhado **`supabase/functions/_shared/ai-client.ts`** com função `callAI({ system, userPrompt, maxTokens, preferReasoning })` que:

1. Tenta Claude primeiro (se `ANTHROPIC_API_KEY` configurada).
2. Em caso de erro (rate limit, auth, payment, 5xx, timeout) ou se a chave estiver ausente → faz fallback automático para Lovable AI Gateway.
3. Loga qual modelo foi usado em cada chamada.

### Edge functions migradas (Claude primário → Gemini fallback)

| Função | Uso atual | Após migração |
|---|---|---|
| `ai-legal` | Análise contratos / pareceres / revisão / chat | Claude → Gemini fallback (chat continua streaming via Gemini) |
| `ai-suggest-message` | Sugestão de mensagens internas | Claude → Gemini fallback |
| `jurisprudencia-search` | Busca + análise IA | API jurisprudência (mantém) + Claude para análise → Gemini fallback |
| `zapi-ai-respond` | Respostas WhatsApp do bot | Claude → Gemini fallback |
| `analyze-viability` (nova) | Parecer de viabilidade | Claude → Gemini fallback |

**Nota sobre streaming:** Claude suporta streaming via SSE, mas para simplicidade do fallback, manteremos streaming **apenas** no chat (`ai-legal` type=chat) usando Gemini direto. As respostas não-streaming (analyses, suggestions, parecer) usam o roteador Claude→Gemini.

### Secret necessária

`ANTHROPIC_API_KEY` — solicitada via `add_secret` no início da implementação. Se o usuário cancelar/não fornecer, o sistema continua funcionando 100% com Lovable AI (o roteador detecta a ausência e vai direto pro fallback).

## Detalhes técnicos

```text
Frontend (React)
   │
   ├─ /viabilidade/novo
   │     ├─ MediaRecorder → base64 → voice-to-text → texto
   │     └─ Form submit → analyze-viability
   │
   └─ /viabilidade (dashboard)

Edge Functions
   ├─ analyze-viability ──┐
   ├─ ai-legal ───────────┤
   ├─ ai-suggest-message ─┼─→ _shared/ai-client.ts
   ├─ jurisprudencia-search┤        │
   └─ zapi-ai-respond ────┘        ├─ Anthropic Claude (primário)
                                   └─ Lovable AI Gemini (fallback)

   voice-to-text ──→ Lovable AI Gemini (audio multimodal)
```

### Arquivos a criar
- `supabase/functions/_shared/ai-client.ts`
- `supabase/functions/analyze-viability/index.ts`
- `supabase/functions/voice-to-text/index.ts`
- `supabase/migrations/<timestamp>_viabilidade.sql`
- `src/pages/viabilidade/Viabilidade.tsx`
- `src/pages/viabilidade/ViabilidadeNovo.tsx`
- `src/hooks/useViabilidade.ts`

### Arquivos a editar
- `src/App.tsx` — rotas
- `src/components/layout/AppSidebar.tsx` — item de menu
- `supabase/functions/ai-legal/index.ts` — usar `_shared/ai-client.ts`
- `supabase/functions/ai-suggest-message/index.ts` — idem
- `supabase/functions/jurisprudencia-search/index.ts` — idem (apenas onde chama IA)
- `supabase/functions/zapi-ai-respond/index.ts` — idem

### Pré-requisito de execução
Ao iniciar a implementação, vou solicitar a secret `ANTHROPIC_API_KEY`. O sistema funciona com ou sem ela (sem ela, usa Lovable AI direto).
