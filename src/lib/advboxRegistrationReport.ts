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
  const tasks = [...new Map(data.tasks.filter(t => processIds.has(t.processId)).sort((a,b) => b.syncedAt.localeCompare(a.syncedAt)).map(t => [t.id,t])).values()];
  const completed = tasks.filter(t => t.status === 'completed');
  const unknownDates = data.clients.filter(c => !sourceDate(c.created)).length + data.processes.filter(p => !sourceDate(p.created)).length;
  return { ...range, clients, processes, newProcesses, tasks, completed, unknownDates };
}

export function registrationMessage(report: ReturnType<typeof registrationReport>) {
  const fmt = (s: string) => s.split('-').reverse().join('/');
  const lines = [`*SCD — Cadastros semanais ADVBox*`, `${fmt(report.start)} a ${fmt(report.end)} (Fortaleza)`, '', `Clientes novos: ${report.clients.length}`, `Processos novos na semana (todos os clientes): ${report.newProcesses.length}`, `Processos vinculados aos clientes novos: ${report.processes.length}`, `Tarefas desses processos: ${report.tasks.length}`, `Concluídas no histórico: ${report.completed.length}`, `Pendentes: ${report.tasks.length - report.completed.length}`, '', '*Clientes novos e acompanhamento*'];
  for (const c of report.clients) {
    lines.push(`\n• ${c.name || 'Nome não informado'} (ADVBox ${c.id})`);
    for (const p of report.processes.filter(p => p.clientIds.some(id => Number(id) === c.id))) {
      lines.push(`  Processo ${p.number || `ADVBox ${p.id}`} — ${p.name || 'Tipo não informado'}`);
      for (const t of report.tasks.filter(t => t.processId === p.id)) lines.push(`  ${t.status === 'completed' ? '✓' : '○'} ${t.title} — ${t.responsible || 'Responsável não informado'}`);
    }
  }
  if (!report.clients.length) lines.push('Nenhum cadastro novo no período.');
  return lines.join('\n');
}