# Correção: abas do menu lateral não recolhem ao clicar

## Causa raiz

Em `src/components/layout/AppSidebar.tsx`, a função `isSectionExpanded` é:

```ts
const isSectionExpanded = (label: string) =>
  expandedSections.includes(label) || activeSection === label;
```

Ou seja, **a seção que contém a rota atual é considerada expandida à força**, independentemente do que o usuário fez. Quando você clica para recolher, o `toggleSection` apenas remove o label de `expandedSections`, mas o segundo termo (`activeSection === label`) continua `true` e a aba reabre imediatamente. Resultado: a aba da rota atual fica travada aberta.

## Correção

Trocar a derivação por estado real:

1. Usar `expandedSections` como única fonte de verdade do estado expandido.
2. Quando a rota muda e cai dentro de uma seção nova, **adicionar** essa seção a `expandedSections` apenas uma vez (auto-expand inicial), por meio de um `useEffect` com `useRef` rastreando a última seção auto-expandida.
3. A partir daí o `toggleSection` consegue abrir/recolher livremente, inclusive a seção da rota ativa.

### Alteração em `src/components/layout/AppSidebar.tsx`

**Imports (linha 1):** adicionar `useEffect` e `useRef`:
```ts
import { useState, useEffect, useRef } from "react";
```

**Substituir o bloco atual (linhas 288-301):**
```ts
const toggleSection = (label: string) => {
  setExpandedSections((prev) =>
    prev.includes(label) ? prev.filter((s) => s !== label) : [...prev, label]
  );
};

const isActive = (path?: string) => path === location.pathname;
const isSectionActive = (section: NavSection) => {
  if (section.path) return isActive(section.path);
  return section.children?.some((c) => location.pathname === c.path || location.pathname.startsWith(c.path + "/"));
};

// Auto-expande a seção da rota atual UMA vez por mudança de rota.
// Depois, o usuário pode recolher/expandir livremente — inclusive a aba ativa.
const lastAutoExpandedRef = useRef<string | null>(null);
useEffect(() => {
  if (activeSection && lastAutoExpandedRef.current !== activeSection) {
    lastAutoExpandedRef.current = activeSection;
    setExpandedSections((prev) =>
      prev.includes(activeSection) ? prev : [...prev, activeSection]
    );
  }
}, [activeSection]);

const isSectionExpanded = (label: string) => expandedSections.includes(label);
```

## Resultado esperado

- Ao navegar para uma página, a aba que contém ela abre automaticamente (mantendo o comportamento atual).
- Clicar de novo na aba recolhe normalmente, mesmo sendo a aba da rota ativa.
- Clicar de novo expande de novo. Sem travamento.

Nenhuma alteração em RLS, schema, rotas ou outros componentes.
