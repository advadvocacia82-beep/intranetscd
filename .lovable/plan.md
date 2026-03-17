## Plano: Implementação Completa do Módulo RH com Integração ADVBox

### Diagnóstico

O módulo RH já possui infraestrutura sólida com tabelas Supabase (`rh_colaboradores`, `rh_departamentos`, `rh_vagas`, `rh_candidatos`, `rh_aplicacoes`, `rh_onboardings`) e páginas funcionais para Colaboradores, Vagas (com Kanban), Banco de Talentos, Onboarding e Avaliação de Desempenho.

**Problemas identificados:**

1. **Colaboradores** usa apenas dados locais (Supabase) — sem integração com ADVBox
2. **Recrutamento** (`Recrutamento.tsx`) é uma página vazia — apenas título
3. **Banco de Talentos** funcional mas sem cadastro direto (só recebe de outras telas) e sem campo de status
4. ADVBox `settings` endpoint retorna **11 usuários reais** com nome, email, telefone — esses devem aparecer como colaboradores

### Solução

#### 1. Integração ADVBox → Colaboradores

Criar `useAdvboxUsers()` no hook `useAdvbox.ts` que busca `settings` e extrai o array `users`. Na página `Colaboradores.tsx`, exibir uma seção "Equipe ADVBox" acima da tabela local, mostrando os colaboradores reais da API com nome, email, telefone e status "Ativo". Manter a gestão local (Supabase) para dados complementares como CPF, salário, departamento.

**Dados reais disponíveis na API (11 pessoas):**

- CLECIANA DA SILVA E SILVA, DENISE MARIA PESSOA DOS SANTOS BOTELHO, JAIRO SOBRAL SOUSA, LEONARDO RIBEIRO DE ARAUJO, LOURIVAL GODINHO DA SILVA JÚNIOR, RAEMILLE CORREA SANTOS, RAFAEL DO NASCIMENTO PINHEIRO, SUELI PEREIRA DIAS, SUELLANE RAFAELLE PONTES DOS SANTOS, SUZANE DO ESPIRITO SANTO SOARES

#### 2. Recrutamento — Implementação Completa

Reescrever `Recrutamento.tsx` com funcionalidades reais:

- Listar vagas abertas com contagem de candidatos
- Pipeline visual (cards por etapa)
- Vincular candidatos a vagas
- Atualizar status do processo seletivo
- Reaproveitar hooks `useVagas`, `useAplicacoes`, `useCandidatos` já existentes

#### 3. Banco de Talentos — Melhorias

Adicionar botão "Novo Candidato" com formulário completo (nome, email, telefone, habilidades, observações, LinkedIn). O campo `banco_talentos` já existe na tabela.

#### 4. KPIs nos Colaboradores com dados ADVBox

Atualizar cards de KPI para incluir total de membros ADVBox + processos por responsável.

### Arquivos


| Ação       | Arquivo                                                                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editar     | `src/hooks/useAdvbox.ts` — adicionar `useAdvboxUsers()`                                                                                            |
| Editar     | `src/pages/rh/Colaboradores.tsx` — seção ADVBox + KPIs reais                                                                                       |
| Reescrever | `src/pages/rh/Recrutamento.tsx` — implementação completa                                                                                           |
| Editar     | `src/pages/rh/BancoTalentos.tsx` — adicionar formulário de cadastleone e filtros esse menu rh o colaborador deve ser ativado por um adm do sistema |
