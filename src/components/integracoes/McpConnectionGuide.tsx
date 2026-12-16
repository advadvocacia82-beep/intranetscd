import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Copy, PlugZap } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID as string | undefined;
export const MCP_ENDPOINT = `https://${projectRef ?? ''}.supabase.co/functions/v1/mcp`;
const CLI = `claude mcp add --transport http scd-connect ${MCP_ENDPOINT}`;

const tools: [string, string][] = [
  ['list_clients', 'Consultar clientes'],
  ['list_processes', 'Consultar processos'],
  ['list_tasks', 'Consultar tarefas'],
  ['list_contracts', 'Consultar contratos'],
  ['list_transactions', 'Consultar receitas e despesas'],
  ['list_charges', 'Consultar cobranças da intranet'],
  ['list_financial_clients', 'Consultar clientes do financeiro'],
  ['consult_asaas', 'Consultar saldo, clientes, cobranças, boleto e Pix no Asaas'],
  ['financial_report', 'Relatório financeiro por período'],
  ['request_financial_operation', 'Pedir boleto/Pix, alteração, cancelamento ou exclusão (só executa após sua autorização aqui)'],
  ['get_operation_status', 'Ver situação de um pedido'],
  ['create_transaction', 'Lançar receita ou despesa interna (operator/manager; não gera cobrança)'],
  ['mark_transaction_paid', 'Dar baixa em lançamento manual sem cobrança Asaas'],
  ['list_personal_expenses', 'Ver suas despesas pessoais (privadas)'],
  ['create_personal_expense', 'Lançar despesa pessoal (privada)'],
  ['tasks_summary', 'Resumo das tarefas por colaborador (mesmo do Painel)'],
  ['list_deadlines', 'Consultar prazos processuais'],
  ['list_movements', 'Consultar andamentos dos processos'],
  ['list_publications', 'Consultar publicações do DJEN'],
  ['list_sentences', 'Consultar sentenças e decisões'],
  ['list_inss', 'Consultar INSS administrativo e judicial'],
  ['list_crm_leads', 'Consultar leads do CRM e etapas do funil'],
  ['list_crm_followups', 'Consultar follow-ups do CRM'],
  ['create_crm_followup', 'Agendar follow-up de lead (só lembrete; não envia mensagem)'],
  ['list_potential_leads', 'Consultar potenciais leads'],
  ['list_whatsapp_conversations', 'Consultar conversas do WhatsApp (somente leitura)'],
  ['get_whatsapp_messages', 'Ler mensagens de uma conversa (somente leitura)'],
  ['list_birthdays', 'Consultar aniversariantes'],
  ['list_agenda', 'Consultar a agenda'],
];

function CopyLine({ label, value }: { label: string; value: string }) {
  const { toast } = useToast();
  return (
    <div className="space-y-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2 rounded-xl border bg-muted/40 p-2">
        <code className="flex-1 break-all text-xs">{value}</code>
        <Button size="icon" variant="ghost" aria-label={`Copiar ${label}`}
          onClick={async () => { await navigator.clipboard.writeText(value); toast({ title: 'Copiado' }); }}>
          <Copy size={16} />
        </Button>
      </div>
    </div>
  );
}

export function McpConnectionGuide() {
  return (
    <Card className="rounded-2xl">
      <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><PlugZap className="text-primary" size={20} />Como conectar o Claude Code</CardTitle></CardHeader>
      <CardContent className="space-y-5 text-sm">
        <CopyLine label="Link do MCP" value={MCP_ENDPOINT} />
        <ol className="list-decimal space-y-2 pl-5">
          <li>Abra o terminal no computador onde o Claude Code está instalado.</li>
          <li>Cole e rode o comando abaixo:</li>
        </ol>
        <CopyLine label="Comando" value={CLI} />
        <ol start={3} className="list-decimal space-y-2 pl-5">
          <li>No Claude Code, digite <code>/mcp</code>, escolha <b>scd-connect</b> e clique em autenticar.</li>
          <li>O navegador abre a intranet: entre com sua conta e clique em <b>Permitir</b>.</li>
          <li>Pronto. Peça em português, por exemplo: "Consulte os pagamentos de hoje" ou "Faça um relatório financeiro deste mês".</li>
        </ol>
        <div className="rounded-xl border p-3">
          <p className="font-medium">Segurança</p>
          <p className="text-muted-foreground">O Claude Code só vê o que sua conta pode ver. Gerar, alterar, cancelar ou excluir cobranças nunca acontece direto: o pedido aparece nesta tela e só é executado quando Sueli clicar em <b>Autorizar e executar</b>. Pedidos expiram em 30 minutos.</p>
        </div>
        <details>
          <summary className="cursor-pointer font-medium">Ferramentas disponíveis ({tools.length})</summary>
          <ul className="mt-2 space-y-1">{tools.map(([n, d]) => <li key={n}><code>{n}</code> — {d}</li>)}</ul>
        </details>
      </CardContent>
    </Card>
  );
}
