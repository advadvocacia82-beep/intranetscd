export const REGISTRATION_REPORT_SECTOR = 'atendimento';
export type RegistrationData = {
  clients: { id: number; name: string | null; created: string | null }[];
  processes: { id: number; number: string | null; name: string | null; created: string | null; clientIds: number[] }[];
  tasks: { id: string; processId: number; title: string; status: string; responsible: string; created: string; syncedAt: string }[];
  syncedAt: string | null;
};

export function sourceDate(value: string | null) {
  if (!value) return null;
  const normalized = value.trim().replace(' ', 'T');
  const date = new Date(/(Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}-03:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function weekRange(day: string) {
  const date = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) throw new Error('Escolha uma data válida');
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  const start = date.toISOString().slice(0, 10);
  date.setUTCDate(date.getUTCDate() + 6);
  return { start, end: date.toISOString().slice(0, 10) };
}

export function registrationReport(data: RegistrationData, day: string) {
  const range = weekRange(day);
  const from = new Date(`${range.start}T00:00:00-03:00`).getTime();
  const until = new Date(`${range.end}T00:00:00-03:00`).getTime() + 86400000;
  const inside = (value: string | null) => { const d = sourceDate(value); return d !== null && d.getTime() >= from && d.getTime() < until; };
  const clients = data.clients.filter(c => inside(c.created));
  const ids = new Set(clients.map(c => c.id));
  const processes = data.processes.filter(p => p.clientIds?.some(id => ids.has(Number(id))));
  const newProcesses = data.processes.filter(p => inside(p.created));
  const processIds = new Set(processes.map(p => p.id));
  const tasks = [...new Map(data.tasks.filter(t => processIds.has(t.processId)).sort((a,b) => a.syncedAt.localeCompare(b.syncedAt)).map(t => [t.id,t])).values()];
  const completed = tasks.filter(t => t.status === 'completed');
  const unknownDates = data.clients.filter(c => !sourceDate(c.created)).length + data.processes.filter(p => !sourceDate(p.created)).length;
  return { ...range, clients, processes, newProcesses, tasks, completed, unknownDates };
}

const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const pad = (n: number) => String(n).padStart(2, '0');
const SEP = '━━━━━━━━━━━━━━━━━━━━';

export function periodLabel(start: string, end: string) {
  const [ys, ms, ds] = start.split('-').map(Number);
  const [ye, me, de] = end.split('-').map(Number);
  if (ys === ye && ms === me) return `${pad(ds)} a ${pad(de)} de ${MONTHS[me - 1]} de ${ye}`;
  if (ys === ye) return `${pad(ds)} de ${MONTHS[ms - 1]} a ${pad(de)} de ${MONTHS[me - 1]} de ${ye}`;
  return `${pad(ds)} de ${MONTHS[ms - 1]} de ${ys} a ${pad(de)} de ${MONTHS[me - 1]} de ${ye}`;
}

export function registrationMessage(report: ReturnType<typeof registrationReport>) {
  const short = (s: string) => s.split('-').reverse().join('/');
  const done = report.completed.length;
  const pending = report.tasks.length - done;
  const linkedClients = report.clients.filter(c => report.processes.some(p => p.clientIds.some(id => Number(id) === c.id)));
  const unlinked = report.clients.filter(c => !linkedClients.includes(c));
  const L: string[] = [
    '*SCD ADVOCACIA*', '*RELATÓRIO SEMANAL | ADVBOX*', '',
    `📅 *Período: ${periodLabel(report.start, report.end)}*`, '',
    '*📊 MOVIMENTAÇÃO DA SEMANA*', '',
    `👤 *${pad(report.clients.length)}* novos clientes cadastrados`, '',
    `📂 *${pad(report.newProcesses.length)}* novos processos cadastrados no total`, '',
    `🔗 *${pad(report.processes.length)}* processos vinculados aos novos clientes`, '',
    `📋 *${pad(report.tasks.length)}* tarefas cadastradas nesses processos`, '',
    `✅ *${pad(done)}* tarefas concluídas`, '',
    `⏳ *${pad(pending)}* tarefas pendentes`, '', SEP, '',
    '*📁 RELAÇÃO DE NOVOS CLIENTES*',
  ];
  if (!report.clients.length) L.push('', 'Nenhum cadastro novo no período.');
  report.clients.forEach((c, i) => {
    L.push('', `*${pad(i + 1)} | ${(c.name || 'Nome não informado').toUpperCase()}*`, `Cliente: \`${c.id}\``);
    const procs = report.processes.filter(p => p.clientIds.some(id => Number(id) === c.id));
    if (!procs.length) L.push('Processo: Sem vínculo identificado na semana');
    for (const p of procs) {
      L.push(`Processo: \`${p.id}\``);
      if (p.name) L.push(`Ação: ${p.name}`);
      for (const t of report.tasks.filter(t => t.processId === p.id)) L.push(`${t.status === 'completed' ? '✅' : '⏳'} ${t.title}${t.responsible ? ` — ${t.responsible}` : ''}`);
    }
  });
  const n = linkedClients.length;
  L.push('', SEP, '', '*🔎 ANÁLISE E CONTROLE*', '',
    `*Cadastros:* ${report.clients.length} clientes ingressaram na base do escritório, sendo que ${n} possuem processos vinculados no período.`, '',
    `*Processos:* Foram registrados ${report.newProcesses.length} novos processos no ADVBox, considerando toda a carteira de clientes.`, '',
    report.tasks.length
      ? `*Tarefas:* Foram identificadas ${report.tasks.length} tarefas nos ${report.processes.length} processos dos novos clientes (${done} concluídas e ${pending} pendentes).`
      : `*Tarefas:* Não foram identificadas tarefas cadastradas nos ${report.processes.length} processos dos novos clientes.`, '',
    '*Acompanhamento:* Necessário verificar se todos os processos possuem responsáveis e atividades definidas.', '',
    SEP, '', '*⚠️ PENDÊNCIAS PARA VERIFICAÇÃO*', '');
  for (const c of unlinked) L.push(`☐ Conferir a situação do cadastro de ${c.name || `cliente ${c.id}`}.`, '');
  if (!report.tasks.length && report.processes.length) L.push(`☐ Verificar a necessidade de cadastrar tarefas nos ${report.processes.length} processos.`, '');
  if (pending) L.push(`☐ Acompanhar as ${pending} tarefas pendentes.`, '');
  L.push('☐ Confirmar os responsáveis por cada processo.', '', '☐ Conferir se os cadastros estão completos e atualizados.', '',
    SEP, '', '*SCD ADVOCACIA*', '_Controle semanal de cadastros e acompanhamento processual._', '',
    `*Fonte:* ADVBox | Período de referência: ${short(report.start).slice(0, 5)} a ${short(report.end)}`);
  return L.join('\n');
}
