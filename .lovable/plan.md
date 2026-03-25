

## Plano: Redesign Premium Dark CRM — Central de Atendimento WhatsApp

### Escopo

Redesign completo da rota `/whatsapp` com visual dark premium estilo Linear/Intercom. Envolve 8 arquivos e CSS customizado. Nenhuma mudança de banco de dados necessária — apenas UI/UX.

---

### Parte 1 — CSS: Design System WhatsApp Dark

Adicionar variáveis CSS e classes utilitárias exclusivas para a rota `/whatsapp` em `src/index.css`:

- Variáveis: `--wa-bg-base`, `--wa-bg-surface`, `--wa-bg-elevated`, `--wa-border`, `--wa-accent-blue`, `--wa-accent-green`, `--wa-accent-amber`, `--wa-danger`, `--wa-text-primary`, `--wa-text-muted`
- Import das fontes `Syne` (headings) e `DM Sans` (body)
- Scrollbar customizada (4px, thumb `var(--wa-border)`)
- Classes `.glow-blue`, `.glow-green` para efeitos de brilho
- Tudo encapsulado com seletor `.wa-dark` para não afetar o resto do sistema

---

### Parte 2 — Layout: Eliminar Tabs, Grid 3 Colunas

**Arquivo:** `src/pages/whatsapp/CentralAtendimento.tsx`

Substituir layout de Tabs por grid de 3 colunas fixas:

```text
┌──────────┬──────────────────┬───────────────────────────────┐
│ Sidebar  │ Lista Conversas  │ Área Principal                │
│  60px    │     320px        │ flex: 1                       │
│ (hover→  │                  │                               │
│  220px)  │                  │                               │
└──────────┴──────────────────┴───────────────────────────────┘
```

- **Sidebar esquerda** (60px, expande para 220px no hover): ícones de navegação para Dashboard, Conversas, Contatos, Agentes IA, Analytics, Configurações, Logs. Item ativo com barra azul lateral 3px. Rodapé com avatar do usuário + badge online.
- **Estado `activeView`** controla qual conteúdo renderizar na coluna principal
- Coluna 2 (lista de conversas) sempre visível quando `activeView === "conversas"`
- Wrapper com classe `.wa-dark` e fundo `#0A0C10`
- Remover header com número conectado (mover para rodapé da sidebar)

---

### Parte 3 — Lista de Conversas Premium

**Arquivo:** `src/pages/whatsapp/ConversasTab.tsx`

- Header: título "Conversas" + botão "+ Nova" azul (#3B82F6)
- Barra de busca: fundo `#161B27`, borda `#1E2130`, border-radius 10px
- Filtros em pills horizontais: `Todas | Não lidas | Aguardando | Resolvidas | Leads`
  - Pill ativo: fundo `#3B82F6`, texto branco
  - Pills inativos: borda `#1E2130`, texto `#64748B`
- Cards de conversa:
  - Avatar circular com iniciais (cor por hash do nome)
  - Nome em `font-weight: 600`, `#F1F5F9`
  - Preview da última mensagem truncada, `#64748B`
  - Timestamp `11px` à direita
  - Badge de não lidas: círculo `#3B82F6` com número branco
  - Ícone de status do agente (ON/OFF)
  - Hover: fundo `#161B27` + borda esquerda 2px `#3B82F6`
  - Selecionado: fundo `#1A2035` + borda esquerda 3px `#3B82F6`

---

### Parte 4 — Header de Conversa + Toggle Agente IA

**Arquivo:** `src/pages/whatsapp/ConversasTab.tsx` (componente `ChatPanel`)

- **Remover** banner/indicador vermelho "IA Desativada"
- Novo toggle no header da conversa (canto superior direito):

```text
┌─────────────────────────────────────┐
│ Agente IA  [ ○──── ]  INATIVO      │
└─────────────────────────────────────┘
```

- OFF: switch cinza `#2D3748`, label "INATIVO" em `#64748B`, borda `#1E2130`
- ON: switch `#3B82F6` com glow, label "ATIVO" em `#3B82F6`, borda `#3B82F6` com glow sutil
- Transição `0.3s cubic-bezier(0.4, 0, 0.2, 1)`
- Ao ativar: micro-animação pulse no ícone + toast "Agente IA ativado para esta conversa"
- Estado padrão: sempre INATIVO
- Estado vazio (sem conversa): ícone animado com pulse + texto centralizado `#64748B`

---

### Parte 5 — Aba IA Redesign Premium

**Arquivo:** `src/pages/whatsapp/IATab.tsx`

- Card de perfil do agente com layout premium (fundo `#111318`, borda `#1E2130`)
- Tabs internas horizontais: `Perfil | Trabalho | Agenda | Treinamentos | Intenções`
  - Tab ativa: underline 2px `#3B82F6` + texto branco
  - Inativas: texto `#64748B`
- Campos com classe `.field-group`: fundo `#161B27`, borda `#1E2130`, border-radius 10px, `focus-within: border-color #3B82F6`
- Propósito: substituir checkboxes por pills toggleáveis
  - Marcado: fundo `rgba(59,130,246,0.15)`, borda `#3B82F6`, check
  - Desmarcado: fundo `#161B27`, borda `#1E2130`
- Dropdown de estilo de comunicação: fundo `#111318`, borda `#1E2130`, sombra `0 8px 32px rgba(0,0,0,0.4)`

---

### Parte 6 — Demais Tabs (Dark Theme)

Aplicar o mesmo design system dark nos componentes:
- **AnalyticsTab.tsx**: cards e gráficos com fundo `#111318`, bordas `#1E2130`
- **ContatosTab.tsx**: lista de contatos com cards estilo premium
- **ConfiguracoesTab.tsx**: painéis com visual dark
- **LogsTab.tsx**: tabela de logs com visual dark

---

### Parte 7 — Layout Especial WhatsApp

**Arquivo:** `src/components/layout/AppLayout.tsx`

Na rota `/whatsapp`, remover padding do `<main>` e overflow para que o grid 3 colunas ocupe 100% da altura disponível. A sidebar principal do app continua visível, a sidebar interna do WhatsApp fica dentro do conteúdo.

---

### Resumo de Arquivos

| Acao | Arquivo |
|------|---------|
| Editar | `src/index.css` — variáveis CSS + classes utilitárias WhatsApp dark |
| Reescrever | `src/pages/whatsapp/CentralAtendimento.tsx` — layout grid 3 colunas + sidebar interna |
| Editar | `src/pages/whatsapp/ConversasTab.tsx` — cards premium, filtros em pills, toggle IA no header |
| Editar | `src/pages/whatsapp/IATab.tsx` — redesign com pills, field-groups, tabs premium |
| Editar | `src/pages/whatsapp/AnalyticsTab.tsx` — dark theme |
| Editar | `src/pages/whatsapp/ContatosTab.tsx` — dark theme |
| Editar | `src/pages/whatsapp/ConfiguracoesTab.tsx` — dark theme |
| Editar | `src/pages/whatsapp/LogsTab.tsx` — dark theme |
| Editar | `src/components/layout/AppLayout.tsx` — remover padding na rota /whatsapp |

