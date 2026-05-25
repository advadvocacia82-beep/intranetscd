
## Objetivo

Em `Novo Lançamento` (Financeiro › Lançamentos), corrigir dois comportamentos:

1. Ao marcar **Parcelar**, a forma de pagamento deve virar **Carnê (parcelado via Asaas)** automaticamente — mas o usuário ainda pode trocar manualmente.
2. Ao selecionar um cliente do ADVBox, **CPF/CNPJ, e-mail e telefone** devem aparecer já preenchidos em campos editáveis, para o usuário ajustar antes de gerar boleto/carnê (resolvendo o erro “O cliente selecionado não tem CPF/CNPJ cadastrado no ADVBox”).

Sem mexer em nada do banco, edge functions, KPIs ou filtros da lista.

---

## Arquivo único afetado

- `src/components/financeiro/NovoLancamentoDialog.tsx`

---

## Mudança 1 — Parcelar vira Carnê automaticamente (editável)

- Adicionar um `useEffect` que observa `parcelar` + `tipo`:
  - Quando `parcelar` passa para `true` em uma **Receita**, faz `setFormaPagamento("carne")` (somente se ainda não estiver em carnê).
  - Quando `parcelar` passa para `false`, se a forma atual for `carne`, voltar para `pix` (default).
- Manter o `Select` de “Forma de pagamento” editável: o usuário pode trocar de carnê para boleto/pix mesmo com parcelar ligado.
- Garantir que a opção **“Carnê (parcelado via Asaas)”** apareça no Select sempre que `tipo === "receita"` (já está), e adicionar `disabled` apenas nas opções que não fazem sentido com parcelar ligado (PIX/Dinheiro/Transferência continuam selecionáveis, mas com aviso visual “— gera 1 cobrança por parcela”).
- No bloco do `Switch` de parcelamento, atualizar o texto auxiliar para deixar claro: “Parcelar ativa carnê no Asaas automaticamente — você pode trocar a forma de pagamento abaixo.”

## Mudança 2 — Dados do cliente do ADVBox editáveis

- Logo abaixo do card cinza com o resumo do cliente selecionado (linhas 881–897), adicionar **3 inputs editáveis**:
  - `CPF/CNPJ` (`selectedClient.document`)
  - `E-mail` (`selectedClient.email`)
  - `Telefone` (`selectedClient.phone`)
- Os campos são **pré-preenchidos** automaticamente quando o cliente é escolhido (fallbacks atuais via `raw.cpf/cnpj/cellphone/...` permanecem) e **editáveis** — qualquer alteração atualiza `selectedClient` via `setSelectedClient({...})`.
- Adicionar máscara leve só para exibição (sem dependência externa): manter o valor cru no estado e exibir o input com `inputMode="numeric"` para CPF/telefone.
- Mostrar um aviso amarelo discreto quando o `document` estiver vazio: “Informe o CPF/CNPJ para gerar boleto/carnê no Asaas.”
- Ajustar `handleSaveAndCharge` e `handleSaveAndCarne`: continuar bloqueando o envio se `selectedClient.document` estiver vazio, mas a mensagem deve sugerir “preencha o CPF/CNPJ no campo acima” (em vez de só dizer que falta no ADVBox).

## Mudança 3 — Botão correto sempre visível p/ carnê

- No `DialogFooter`, hoje o botão “Salvar e imprimir carnê” só aparece quando `formaPagamento === "carne"`. Com a Mudança 1 isso já vai acontecer automaticamente ao marcar Parcelar, mas vou reforçar a condição para também considerar `parcelar === true && tipo === "receita"` — assim, mesmo se o usuário trocar a forma manualmente, o botão de carnê continua disponível enquanto o parcelamento estiver ligado.

---

## Fora de escopo (não vou mexer)

- KPIs do mês atual, filtros da listagem, RLS, hooks de cobrança Asaas, sincronização ADVBox, edge functions.
- Nenhuma alteração de schema ou migration.

## Validação

- Abrir `Nova Receita` → marcar **Parcelar** → ver Forma de pagamento mudar para “Carnê (parcelado via Asaas)” e o botão “Salvar e imprimir carnê (Nx)” aparecer.
- Selecionar um cliente sem CPF no ADVBox → digitar CPF manualmente nos campos novos → gerar carnê com sucesso (sem o erro vermelho atual).
- Desmarcar Parcelar → forma volta para PIX e botão de carnê some.
