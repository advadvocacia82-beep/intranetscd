

## Plano: Configuração de Sistema — Ativar/Desativar Módulos

### Objetivo
Criar uma página administrativa onde o admin pode ativar ou desativar cada módulo do sistema. Módulos desativados desaparecem do menu lateral (sidebar) para todos os usuários.

### Arquitetura

1. **Tabela `system_modules`** no banco de dados para persistir o estado de cada módulo
2. **Hook `useSystemModules`** para buscar módulos ativos (com cache)
3. **Filtro no `AppSidebar`** que oculta seções desativadas
4. **Página admin `ConfiguracaoSistema`** com switches para cada módulo

### Implementação

#### 1. Migração — Tabela `system_modules`

```sql
CREATE TABLE public.system_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_key TEXT UNIQUE NOT NULL,    -- ex: "juridico", "financeiro", "whatsapp"
  label TEXT NOT NULL,                -- nome de exibição
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.system_modules ENABLE ROW LEVEL SECURITY;

-- Todos autenticados podem ler (para filtrar o menu)
CREATE POLICY "Authenticated can read modules"
  ON public.system_modules FOR SELECT TO authenticated USING (true);

-- Apenas admins podem modificar
CREATE POLICY "Admins can update modules"
  ON public.system_modules FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Seed com todos os módulos atuais do sidebar
INSERT INTO public.system_modules (module_key, label, enabled) VALUES
  ('dashboards', 'Dashboards', true),
  ('juridico', 'Jurídico', true),
  ('ia', 'Inteligência Artificial', true),
  ('financeiro', 'Financeiro', true),
  ('crm', 'CRM', true),
  ('rh', 'RH', true),
  ('comunicacao', 'Comunicação', true),
  ('documentos', 'Documentos', true),
  ('projetos', 'Projetos e Tarefas', true),
  ('okrs', 'OKRs e Metas', true),
  ('gestao', 'Gestão', true),
  ('whatsapp', 'WhatsApp', true),
  ('autenticador', 'Autenticador', true),
  ('utilidades', 'Utilidades', true),
  ('integracoes', 'Integrações', true),
  ('seguranca', 'Segurança', true),
  ('configuracoes', 'Configurações', true);
```

A seção "Administração" **não** será incluída na tabela — nunca pode ser desativada.

#### 2. Hook `useSystemModules` (novo arquivo)

- Busca todos os registros de `system_modules`
- Retorna um `Set<string>` dos `module_key` habilitados
- Expõe `toggleModule(key, enabled)` para o admin
- Usa `react-query` com `staleTime` alto para performance

#### 3. Sidebar — Adicionar `moduleKey` a cada seção

Cada `NavSection` no `AppSidebar` receberá um campo `moduleKey?: string` que mapeia para a chave na tabela. Ex:
```typescript
{ label: "Jurídico", icon: Scale, moduleKey: "juridico", children: [...] }
```

Na filtragem:
```typescript
const visibleSections = navSections.filter(s => {
  if (s.adminOnly && !isAdmin) return false;
  if (s.moduleKey && !enabledModules.has(s.moduleKey)) return false;
  return true;
});
```

#### 4. Página admin `ConfiguracaoSistema`

- Lista todos os módulos com um `Switch` ao lado de cada um
- Organizado em cards ou tabela simples
- Feedback visual imediato ao ativar/desativar
- Toast de confirmação
- Acessível via `/admin/configuracao-sistema`

#### 5. Adicionar ao menu e rotas

- Nova entrada em `navSections` dentro de "Administração": `{ label: "Configuração do Sistema", path: "/admin/configuracao-sistema" }`
- Nova `<Route>` em `App.tsx`

### Arquivos

| Ação | Arquivo |
|------|---------|
| Migração | Nova tabela `system_modules` com seed |
| Criar | `src/hooks/useSystemModules.ts` |
| Criar | `src/pages/admin/ConfiguracaoSistema.tsx` |
| Editar | `src/components/layout/AppSidebar.tsx` — adicionar `moduleKey` + filtro |
| Editar | `src/App.tsx` — nova rota |

