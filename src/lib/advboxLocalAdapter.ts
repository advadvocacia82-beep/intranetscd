/**
 * Adapter: converte linhas das tabelas locais (advbox_*) no shape
 * que as páginas legadas (que usavam useAdvbox.ts) esperam.
 * Mantemos isto isolado para evitar refatorações invasivas em várias telas.
 */

export interface AdvboxLawsuitView {
  id: number;
  process_number?: string;
  type?: string;
  group?: string;
  stage?: string;
  step?: string;
  responsible?: string;
  responsible_id?: number;
  customers?: Array<{ customer_id?: number; name?: string; identification?: string; origin?: string }>;
  status_closure?: string | null;
  notes?: string;
  process_date?: string;
  protocol_number?: string;
  fees_expec?: number;
  fees_money?: number;
  folder?: string;
  // mantém raw para drill-down
  __raw?: any;
}

export function mapAdvboxLawsuit(row: any): AdvboxLawsuitView {
  const raw = row?.raw || {};
  return {
    id: Number(row.advbox_id),
    process_number: row.number || raw.process_number || "",
    type: raw.type || row.area || "",
    group: raw.group || "",
    stage: raw.stage || row.phase || "",
    step: raw.step || "",
    responsible: row.responsible_name || raw.responsible || "",
    responsible_id: row.responsible_id || raw.responsible_id,
    customers: Array.isArray(raw.customers) ? raw.customers : (row.customer_name ? [{ name: row.customer_name }] : []),
    status_closure: raw.status_closure ?? row.encerrado_at ?? null,
    notes: raw.notes,
    process_date: raw.process_date || row.distribuicao_at,
    protocol_number: raw.protocol_number,
    fees_expec: raw.fees_expec,
    fees_money: raw.fees_money,
    folder: raw.folder,
    __raw: raw,
  };
}

export interface AdvboxTaskView {
  id: number;
  title: string;
  task_type_name?: string;
  process_number?: string;
  customers?: any;
  customer?: any;
  customers_display?: string;
  users: Array<{ id?: number; user_id?: number; name?: string; user_name?: string; done?: boolean }>;
  done: boolean;
  deadline?: string;
  date_start?: string;
  date_end?: string;
  urgent?: boolean;
  important?: boolean;
  comments?: string;
  __raw?: any;
}

export function mapAdvboxTask(row: any): AdvboxTaskView {
  const raw = row?.raw || {};
  return {
    id: Number(row.advbox_id),
    title: row.title || raw.task || raw.title || "Tarefa",
    task_type_name: raw.task_type_name || raw.task,
    process_number: raw.process_number || (raw.lawsuit?.process_number) || "",
    customers: raw.customers,
    customer: raw.customer,
    customers_display: typeof raw.customers === "string" ? raw.customers : undefined,
    users: Array.isArray(raw.users) ? raw.users : [],
    done: !!row.done,
    deadline: row.date_deadline || raw.date_deadline || raw.deadline,
    date_start: row.start_date || raw.date_start || raw.date,
    date_end: raw.date_end,
    urgent: !!raw.urgent,
    important: !!raw.important,
    comments: raw.comments || raw.notes,
    __raw: raw,
  };
}

export interface AdvboxMovementView {
  id: string;
  date?: string;
  title?: string;
  description?: string;
  text?: string;
  process_number?: string;
  header?: string;
  protocol?: string;
  customers?: any;
  content?: string;
  type?: string;
  stage?: string;
  responsible?: string;
  group?: string;
  lawsuit_id?: number;
  __raw?: any;
}

export function mapAdvboxMovement(row: any): AdvboxMovementView {
  const raw = row?.raw || {};
  return {
    id: row.id || row.advbox_id,
    date: row.date || raw.date,
    title: raw.title || row.description || raw.description,
    description: row.description || raw.description,
    text: raw.text,
    process_number: raw.process_number || "",
    header: raw.header || raw.court,
    protocol: raw.protocol_number || raw.protocol,
    customers: raw.customers,
    content: raw.content,
    type: row.type || raw.type,
    stage: raw.stage,
    responsible: raw.responsible,
    group: raw.group,
    lawsuit_id: row.lawsuit_id ?? raw.lawsuit_id,
    __raw: raw,
  };
}

export interface AdvboxClientView {
  id: number;
  name: string;
  identification?: string;
  email?: string;
  cellphone?: string;
  phone?: string;
  city?: string;
  state?: string;
  birthdate?: string;
  gender?: string;
  civil_status?: string;
  occupation?: string;
  origin?: string;
  notes?: string;
  street?: string;
  region?: string;
  lawsuits?: any[];
  __raw?: any;
}

export function mapAdvboxClient(row: any): AdvboxClientView {
  const raw = row?.raw || {};
  return {
    id: Number(row.advbox_id),
    name: row.name || raw.name,
    identification: row.document || raw.identification,
    email: row.email || raw.email,
    cellphone: raw.cellphone,
    phone: row.phone || raw.phone,
    city: raw.city,
    state: raw.state,
    birthdate: raw.birthdate,
    gender: raw.gender,
    civil_status: raw.civil_status,
    occupation: raw.occupation,
    origin: raw.origin,
    notes: raw.notes,
    street: raw.street,
    region: raw.region,
    lawsuits: raw.lawsuits,
    __raw: raw,
  };
}
