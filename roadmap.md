- [x] CRM 52c8a60: aplicar migration original de follow-ups, mantendo envio automático desligado
- [x] CRM 52c8a60: publicar três funções e criar um agendamento HTTP de cinco minutos com credencial gerenciada existente
- [x] CRM 52c8a60: sete testes passaram, consultas conferidas, função rejeitou credencial inválida e build OK
- [x] CRM 52c8a60: publicação da interface solicitada em 11/12, com autorização para prosseguir com os quatro alertas críticos existentes; implantação e validação visual da nova aba não confirmadas
- [x] Contratos: atribuição única, honorários percentuais e eventos mensais; dez testes e build OK, outubro real e vínculos validados com conta autenticada, vínculos temporários restaurados, sem publicar
- [x] Modelos: corrigir leitor Word indisponível; 41 testes e importação/parâmetros/salvamento autenticado validados sem publicar
- [x] Modelos: reproduzir cadastro e geração de parâmetros, corrigir causas e testar lista de curatela
- [x] Modelos: cadastrar exemplo autorizado e entregar relatório sem publicar
- [x] MCP: OAuth ativado e 11 ferramentas protegidas geradas; APIs existentes preservadas
- [x] MCP: solicitações financeiras com autorização humana exclusiva de Sueli, logs e nove testes sem operações reais
- [x] MCP: documentação Claude Code, retorno de login e telas verificados na prévia
- [x] MCP: funções auxiliares implantadas e publicação solicitada em 05/11
- [ ] MCP: validar conexão Claude Code, consentimento válido aprovar/recusar e consulta Asaas ao vivo — depende da implantação/publicação autorizada
- [ ] MCP: ampliar demais funcionalidades da intranet — depende de revisão específica de permissões; não expor proxy irrestrito
- [x] Relatório semanal ADVBox: novos clientes, processos e tarefas; destino WhatsApp Escritório configurável, seis testes e dados reais conferidos sem envio nem publicação
- [x] Aniversariantes: trocar parabéns e conexão para Z-API Escritório; três testes aprovados e conexão confirmada no navegador sem envio real
- [x] Sentenças: analisar integrações e apresentar plano para aprovação antes da implementação
- [x] Sentenças: implementar cadastro, documentos, análise, recursos, cumprimento e integrações após aprovação do plano
- [x] Sentenças: validar cadastro/edição privados, documento real, análise com citações, revisão/PDF, saldo, confirmação, vínculos idempotentes, acesso anônimo e telas sem publicar nem movimentar valores
- [ ] Sentenças: validar análise e OCR com sentença real — aguarda documento judicial autorizado
- [ ] Sentenças: validar acesso como responsável e colaborador sem autorização — aguarda escolha e autorização de conta para teste
- [x] Criar backup dos fluxos WhatsApp e Comunicação antes das alterações
- [x] Unificar chave oficial de conversa Z-API por instância, chat e setor
- [x] Reparar grupos reais do Escritório sem apagar mensagens ou conversas
- [x] Implementar histórico completo e rápido com paginação progressiva
- [x] Completar metadados de contatos, grupos e participantes
- [x] Exibir autor, foto e identificação consistente nas mensagens de grupo
- [x] Reforçar Realtime, reconexão, deduplicação e métricas de latência
- [x] Melhorar Comunicação > Mensagens com perfis, cargo/setor e não lidas
- [ ] Validar separação Escritório/Comercial, integridade e telas desktop/celular
- [x] Não publicar sem autorização explícita

- [x] Corrigir nomes numéricos/LID no WhatsApp sem sobrescrever nomes válidos
- [x] Corrigir login, cadastro e recuperação de acesso
- [x] Aplicar design premium minimalista na tela de acesso
- [x] Testar autenticação e WhatsApp, além das telas desktop/celular
- [ ] Não publicar sem autorização explícita

- [x] Tarefas: aplicar reestruturação com separação autorizada dos agendamentos, depois aplicar autor; arquivos originais e tarefas_historico preservados; configurações e dois agendamentos conferidos
- [ ] Tarefas: função de conferência tarefas_cron_listar não aplicada por depender de leitura de cron.job, bloqueada pelo Lovable Cloud; agendamentos consultáveis pela ferramenta própria

- [x] Novas tarefas: aviso preparado após gravação da coleta sem esperar outro ciclo; testes passaram sem envio de teste
- [x] Novas tarefas: autorização recebida; tarefas-avisos e advbox-sync-history implantadas; somente aviso_nova ativo, fora do modo teste, com corte de estoque na ativação; autenticação inválida rejeitada
- [ ] Novas tarefas: confirmar primeira entrega real — depende de nova tarefa após a ativação e chegada pela coleta ADVBox; não criar tarefa nem enviar teste sem pedido

- [x] PR #3: duas alterações de banco aplicadas, sync-advbox-financial implantada e publicação da interface solicitada em 15/12
- [ ] PR #3: baixa/edição de parcela de acordo falha (`record "new" has no field "deleted_at"` no gatilho compartilhado das parcelas) — aguarda correção autorizada; testes de parcelas, quitação, CSV, exclusão e papéis operator/viewer não concluídos
- [ ] PR #3: sync-advbox-financial interrompida por "CPU Time exceeded" no offset 600, status ficou "running" — aguarda decisão; teste de exclusão real aguarda OK da Sueli
- [ ] PR #3: acordo de teste 8e61be6b (Leonardo Ribeiro, R$ 1.000,00, 3 parcelas) mantido no banco para reteste — excluir após a correção

- [x] Notas Fiscais: redesenho da lista/detalhe/emissão em 3 passos, impressão e download do PDF oficial, cancelamento com motivo e nota substituta, agente de envio (desligado); migração 20261215120000 aplicada e bucket privado notas-fiscais criado; 57 testes + guardas e build OK; lista, painel, emissão e agente conferidos no navegador sem emitir/cancelar/enviar
- [x] Notas Fiscais: com autorização da Sueli em 15/12, publicadas asaas-invoices, asaas-invoice-pdf (nova), asaas-webhook e whatsapp-queue-worker; função nova rejeita credencial inválida (401); publicação da interface solicitada, implantação não confirmada
- [ ] Notas Fiscais: testar com dados reais impressão/download, envio ao cliente (número controlado), cancelamento e nota substituta — depende da Sueli; agente segue desligado
- [ ] Notas Fiscais: interruptor "não enviar para este cliente" só existe no detalhe da nota (não há tela de cliente do Asaas); feriados não entram em "dias úteis" do envio; PrintNode sem credenciais

- [x] Pix nas cobranças: botão "Gerar Pix" (lançamentos, Transações, Boletos & Cobranças, Inadimplência, Visão por Cliente), janela com QR/Copia e Cola/impressão/WhatsApp, função nova asaas-pix-cobranca (só leitura), QR também para boleto na criação, forma "Boleto + Pix"; migração 20261215140000 aplicada; 27 testes novos + guardas OK, sem chamadas reais
- [x] Pix nas cobranças: com autorização da Sueli em 16/12, publicadas asaas-pix-cobranca (nova), asaas-create-charge, asaas-validar-cobranca e whatsapp-queue-worker; publicação da tela solicitada; 22 testes simulados e typecheck passaram, sem geração nem envio real
- [ ] Pix nas cobranças: confirmar implantação da tela e testar com cobrança real e número controlado — depende da validação da Sueli

- [x] Notas por baixa manual: opção nova (desligada), fila "Agendada" de 30 min, origem na lista, quem deu a baixa no histórico, "Tentar de novo"; alteração de banco 20261217100000 aplicada; 24 testes simulados + guardas OK; banco conferido em operação desfeita; tela conferida sem salvar
- [ ] Notas por baixa manual: publicar asaas-invoices, asaas-webhook, asaas-baixa-manual, asaas-update-charge e a tela, e criar o agendamento de 5 min (288 execuções/dia) — aguarda autorização da Sueli; sem isso a opção não aparece no site e nada é enviado
- [ ] Teste antigo do Portal do Cliente (PortalProcessoDetalhes, "documentos.map") falha — fora deste pedido, não alterado

- [x] Notas por baixa manual: funções publicadas e conferência da fila a cada 5 min (`nfse-baixas-manuais-5min`) criada em 17/12/2026; opção segue desligada até a gestão ligar e testar.
- [x] Notas Fiscais: endereço do cliente buscado no ADVBox (tela Conferir, emissão automática, histórico e "Puxar endereços do ADVBox") — pronto na prévia em 17/12/2026, testes simulados.
- [x] Notas Fiscais (endereço do ADVBox): com autorização da Sueli em 17/12/2026, asaas-invoices e asaas-webhook publicadas; publicação da tela solicitada para intranetscd.lovable.app; 100 testes simulados e typecheck passaram, sem emitir notas nem alterar clientes reais durante a conferência.
- [ ] Notas Fiscais (endereço do ADVBox): confirmar conclusão da publicação e validar gravação real de endereço no Asaas — depende de teste controlado autorizado pela Sueli.
- [x] Notas Fiscais 100% automáticas (pedido da Sueli em 17/12/2026): endereço completado sozinho pelo CPF/CNPJ no ADVBox (sem conferência; lote removido), emissão na hora da baixa (sem os 30 min; baixa desfeita só avisa) e envio automático pelo WhatsApp do escritório com a emissão automática ligada (telefone do ADVBox quando falta no Asaas) — pronto na prévia, migração `20261218090000_nfse_emissao_imediata.sql` aplicada, testes simulados.
- [x] Notas Fiscais 100% automáticas: com autorização da Sueli em 17/12/2026, publicadas `asaas-invoices`, `asaas-webhook`, `asaas-baixa-manual`, `asaas-update-charge`, `whatsapp-queue-worker`; publicação da tela solicitada para intranetscd.lovable.app; 125 testes simulados e typecheck passaram, sem operações reais; conferência da fila de 5 min confirmada ativa.
- [ ] Notas Fiscais 100% automáticas: confirmar conclusão da publicação da tela e validar emissão/endereço/envio reais com número controlado — aguarda teste autorizado pela Sueli.
