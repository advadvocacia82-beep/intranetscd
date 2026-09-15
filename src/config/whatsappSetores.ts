/**
 * Configuração de cada conta de WhatsApp.
 *
 * Integração exclusiva Z-API. Os dois menus usam o MESMO
 * componente visual, porém cada um com sua conta: número, conversas, contatos,
 * atendentes, agentes de IA, instância e histórico permanecem separados.
 */
export interface WhatsAppSetorConfig {
  sector: "atendimento" | "comercial";
  titulo: string;
  /** Texto quando a conta ainda não tem conversas. */
  vazio: string;
  /** Edge function que importa mensagens novas. */
  syncMessagesFn: string;
  /** Edge function que atualiza foto/nome do contato (opcional). */
  syncProfileFn?: string;
  /** Edge function de status/QR Code da instância (opcional). */
  qrFn?: string;
  /** Edge function de diagnóstico/logs (opcional). */
  diagnosticsFn?: string;
  /** Edge function de configurações do setor (opcional). */
  settingsFn?: string;
  /** Rota da tela de agentes de IA do setor. */
  agentesLink: string;
  /** Rota das configurações da instância / atendente humano. */
  configuracoesLink?: string;
  /** Rota para criar agendamento a partir de um contato. */
  agendaLink: (phone: string) => string;
  /** Rótulo do botão de conexão por QR Code. */
  conectarLabel?: string;
}

export const WA_COMERCIAL: WhatsAppSetorConfig = {
  sector: "comercial",
  titulo: "WhatsApp Comercial",
  vazio: "Nenhuma conversa no setor Comercial ainda.",
  syncMessagesFn: "zapi-sync-history",
  syncProfileFn: "zapi-sync-profile",
  qrFn: "zapi-instance-qr",
  diagnosticsFn: "comercial-wa-diagnostics",
  settingsFn: "comercial-wa-settings",
  agentesLink: "/automacao/agentes?sector=comercial",
  configuracoesLink: "/comercial/whatsapp/configuracoes",
  agendaLink: (phone) => `/comercial/agenda?lead=${encodeURIComponent(phone)}`,
  conectarLabel: "Conectar WhatsApp Comercial",
};

export const WA_ESCRITORIO: WhatsAppSetorConfig = {
  sector: "atendimento",
  titulo: "WhatsApp Escritório",
  vazio: "Nenhuma conversa do escritório ainda.",
  syncMessagesFn: "zapi-sync-history",
  syncProfileFn: "zapi-sync-profile",
  qrFn: "zapi-instance-qr",
  diagnosticsFn: "zapi-diagnostics",
  agentesLink: "/automacao/agentes?sector=atendimento",
  agendaLink: (phone) => `/utilidades/agenda?contato=${encodeURIComponent(phone)}`,
  conectarLabel: "Conectar WhatsApp Escritório",
};
