import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Scale,
  Brain,
  DollarSign,
  Users,
  MessageSquare,
  Settings,
  Shield,
  Plug,
  Wrench,
  Workflow,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  LogOut,
  Search,
  PanelLeftClose,
  PanelLeft,
  UserCog,
  User,
  Target,
  BarChart3,
  MessageCircle,
  HardDrive,
  CreditCard,
  Newspaper,
  Activity,
  CalendarClock,
  CheckSquare,
  GitBranch,
  Landmark,
  Gavel,
  Coins,
  ScrollText,
  FileCheck,
  ClipboardList,
  Star,
  FileSignature,
  FileStack,
  Library,
  GraduationCap,

} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useProfile } from "@/hooks/useProfile";
import { useSystemModules } from "@/hooks/useSystemModules";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";
import { useComercialAccess } from "@/hooks/useComercialAccess";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
import { useDjenNovasCount } from "@/hooks/useDjenNovasCount";
import { useContadorMinhasTarefas } from "@/hooks/useTarefasDados";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import logo from "@/assets/logo-scd.jpeg";

interface NavChild {
  label: string;
  path: string;
  adminOnly?: boolean;
  moduleKey?: string;
  icon?: React.ElementType;
  /** Grupo dentro da seção (ex.: "CADASTROS") */
  group?: string;
  /** Marca como sincronizado com ADVBox (dot em vez de badge de texto) */
  advboxSync?: boolean;
  /** Sinônimos para a busca do menu */
  synonyms?: string[];
  /** Submenu de 3º nível (ex.: Precatórios & RPV → Precatórios / RPV / Alvarás) */
  subItems?: Array<{ label: string; path: string; icon?: React.ElementType }>;
}

interface NavSection {
  label: string;
  icon: React.ElementType;
  path?: string;
  children?: NavChild[];
  adminOnly?: boolean;
  moduleKey?: string;
  /** Ordem dos grupos dentro da seção */
  groupOrder?: string[];
  /** Legenda no rodapé do grupo (ex.: legenda ADVBox) */
  footerNote?: string;
}


const navSections: NavSection[] = [
  {
    label: "Dashboards",
    icon: LayoutDashboard,
    // Sem moduleKey: menu global (inclui Aniversariantes) para todo usuário aprovado

    children: [
      { label: "Principal", path: "/", icon: LayoutDashboard },
      { label: "Aniversariantes", path: "/juridico/aniversariantes", icon: Users, advboxSync: true },
      { label: "Agenda", path: "/utilidades/agenda", icon: CalendarClock },
    ],
  },
  {
    label: "Portal do Cliente",
    icon: User,
    children: [
      { label: "Visão Geral", path: "/portal-admin" },
      { label: "Clientes", path: "/portal-admin/clientes" },
      { label: "Processos Vinculados", path: "/portal-admin/processos" },
      { label: "Convites e Links", path: "/portal-admin/convites" },
      { label: "Atualizações Enviadas", path: "/portal-admin/atualizacoes" },
      { label: "Mensagens dos Clientes", path: "/portal-admin/mensagens" },
      { label: "Documentos", path: "/portal-admin/documentos" },
      { label: "Configurações", path: "/portal-admin/configuracoes" },
      { label: "Logs", path: "/portal-admin/logs" },
    ],
  },
  {
    label: "Comercial",
    icon: Target,
    moduleKey: "comercial",
    children: [
      { label: "WhatsApp", path: "/comercial/whatsapp", icon: MessageCircle },
      { label: "CRM & Pipeline", path: "/comercial/crm", icon: GitBranch },
      { label: "Agenda", path: "/comercial/agenda", icon: CalendarClock },
      { label: "Automação & Agentes IA", path: "/automacao/agentes?sector=comercial", icon: Brain },
    ],
  },
  {
    label: "Jurídico",
    icon: Scale,
    moduleKey: "juridico",
    groupOrder: ["CADASTROS", "ACOMPANHAMENTO", "PRODUÇÃO", "PREVIDENCIÁRIO"],
    footerNote: "● sincronizado com ADVBOX",
    children: [
      { group: "CADASTROS", label: "Clientes", path: "/juridico/clientes", icon: Users, advboxSync: true, synonyms: ["cliente","pessoas","cadastro"] },
      { group: "CADASTROS", label: "Processos", path: "/juridico/processos", icon: FileCheck, advboxSync: true, synonyms: ["processo","cnj","autos"] },
      { group: "ACOMPANHAMENTO", label: "Publicações", path: "/publicacoes-dje", icon: Newspaper, synonyms: ["djen","dje","intimação","intimacao","diário","diario","publicacao"] },
      { group: "ACOMPANHAMENTO", label: "Andamentos", path: "/juridico/andamentos", icon: Activity, synonyms: ["andamento","movimento"] },
      { group: "ACOMPANHAMENTO", label: "Movimentações", path: "/juridico/movimentacoes", icon: Activity, advboxSync: true, synonyms: ["movimentacao","movimentacoes"] },
      { group: "ACOMPANHAMENTO", label: "Prazos", path: "/juridico/prazos", icon: CalendarClock, synonyms: ["prazo","vencimento"] },
      { group: "ACOMPANHAMENTO", label: "Sentenças", path: "/juridico/sentencas", icon: Gavel, moduleKey: "sentencas", synonyms: ["sentenca","sentença","recurso","cumprimento"] },
      { group: "PRODUÇÃO", label: "Tarefas", path: "/juridico/tarefas", icon: CheckSquare, advboxSync: true, synonyms: ["tarefa","to-do"] },
      { group: "PRODUÇÃO", label: "Indicadores (BI)", path: "/juridico/business-intelligence", icon: BarChart3, advboxSync: true, synonyms: ["bi","indicadores","business"] },
      { group: "PREVIDENCIÁRIO", label: "INSS Administrativo", path: "/juridico/inss-administrativo", icon: Landmark, synonyms: ["inss","previdenciário","previdenciario","administrativo"] },
      { group: "PREVIDENCIÁRIO", label: "INSS Judicial", path: "/juridico/inss-judicial", icon: Gavel, synonyms: ["inss","judicial","previdenciário","rpv","perícia","pericia","sentença"] },
      { group: "PREVIDENCIÁRIO", label: "Implantação de Benefício", path: "/juridico/implantacao-beneficio", icon: ClipboardList, synonyms: ["implantacao","beneficio","implantação","benefício"] },
      { group: "PREVIDENCIÁRIO", label: "Viabilidade Jurídica", path: "/viabilidade", icon: ShieldCheck, synonyms: ["viabilidade","análise","analise"] },
    ],
  },

  {
    label: "Inteligência Artificial",
    icon: Brain,
    // Sem moduleKey: visível globalmente para todo usuário aprovado
    children: [
      { label: "Agentes de IA", path: "/ia/agentes", synonyms: ["agente","ia","chat","assistente"] },
      { label: "Humanizador de Texto", path: "/ia/humanizador", synonyms: ["humanizador","humanizar","texto","reescrever","revisar","detector"] },
      { label: "Transcrever Vídeos", path: "/ia/transcrever", synonyms: ["transcrever","transcricao","transcrição","video","audio","áudio","whisper"] },
      { label: "Cadastros semanais", path: "/ia/cadastros-semanais", icon: Users, moduleKey: "cadastros_semanais", adminOnly: true, synonyms: ["clientes novos", "cadastros", "semanal", "secretaria", "relatorio", "advbox"] },
      { label: "Histórico de Uso", path: "/ia/agentes/historico", synonyms: ["historico","histórico","uso","consumo"] },
    ],
  },
  {
    label: "Documentos",
    icon: FileStack,
    children: [
      { label: "Modelos", path: "/modelos", icon: Library, synonyms: ["modelo","modelos","template","templates","peticao","petição","contrato","procuracao","procuração","variavel","variáveis","biblioteca"] },
      { label: "RotaDoc", path: "/documentos/rotadoc/ferramentas", icon: Wrench, synonyms: ["pdf","juntar","dividir","comprimir","ocr","ilovepdf","converter","assinar","ferramentas"] },
      { label: "Atas de Reunião", path: "/documentos/atas-reuniao", icon: FileSignature, synonyms: ["ata","atas","reunião","reuniao","meet","transcrição"] },
      { label: "Documentos dos Clientes", path: "/documentos/arquivos-escritorio", icon: HardDrive, synonyms: ["drive","google drive","arquivos","pasta","pastas","arquivos do escritório","nuvem","documentos dos clientes","pasta oficial"] },
      { label: "Formulários", path: "/documentos/formularios", icon: ClipboardList, synonyms: ["formulario","formulários","captação","captacao","cliente novo","atendimento","link","qr code","ficha"] },
      { label: "Avaliações", path: "/documentos/avaliacoes", icon: Star, moduleKey: "avaliacoes_clientes", synonyms: ["avaliacao","avaliações","satisfação","satisfacao","estrelas","google","feedback","qr code","cliente"] },
    ],
  },
  {
    label: "Financeiro",
    icon: DollarSign,
    moduleKey: "financeiro",
    children: [
      { label: "Transações", path: "/financeiro/transacoes" },
      { label: "Visão por Cliente", path: "/financeiro" },
      { label: "Painel", path: "/financeiro/painel" },
      { label: "Boletos & Cobranças", path: "/financeiro/cobrancas" },
      { label: "Inadimplência", path: "/financeiro/inadimplencia" },
      {
        label: "Precatórios & RPV",
        path: "/financeiro/precatorios-rpv",
        synonyms: ["precatorio", "precatório", "rpv", "alvara", "alvará", "requisição de pequeno valor"],
        subItems: [
          { label: "Precatórios", path: "/financeiro/precatorios-rpv/precatorios", icon: Landmark },
          { label: "RPV", path: "/financeiro/precatorios-rpv/rpv", icon: Coins },
          { label: "Alvarás", path: "/financeiro/precatorios-rpv/alvaras", icon: ScrollText },
        ],
      },
      { label: "Acordos Judiciais", path: "/financeiro/acordos-judiciais", synonyms: ["acordo", "acordos", "acordo judicial", "parcelas do acordo", "controle de acordos"] },
      { label: "Agenda do Financeiro", path: "/financeiro/agenda", synonyms: ["agenda", "calendario", "calendário", "vencimentos", "agenda financeira"] },
      { label: "Relatório Gerencial", path: "/financeiro/relatorio-gerencial" },
      { label: "Relatórios", path: "/financeiro/relatorios" },
      { label: "Faturamento por Cliente", path: "/financeiro/faturamento-cliente" },
      { label: "Contratos", path: "/financeiro/contratos" },
      { label: "Notas Fiscais", path: "/financeiro/notas-fiscais" },
      { label: "Despesa pessoal", path: "/financeiro/despesa-pessoal", synonyms: ["despesa pessoal","pessoal","gastos pessoais","controle pessoal","minhas despesas"] },
      { label: "Integração com Claude", path: "/financeiro/integracao-claude", synonyms: ["claude","mcp","api","api key","chave","cli","terminal","integracao","integração"] },
      { label: "Auditoria ADVBox", path: "/financeiro/auditoria" },
      { label: "Configurações", path: "/financeiro/centros-custo" },
    ],
  },
  {
    label: "Automação de Fluxos",
    icon: Workflow,
    moduleKey: "automacao",
    children: [
      { label: "Visão Geral", path: "/automacao", synonyms: ["automacao","automação","fluxo","fluxos","painel"] },
      { label: "Fluxos", path: "/automacao/fluxos", synonyms: ["fluxo","construtor","etapas","tarefas","advbox"] },
      { label: "Modelos Prontos", path: "/automacao/modelos", synonyms: ["modelo","modelos","template","biblioteca","padrao","padrão","pronto"] },
      { label: "Execuções", path: "/automacao/execucoes", synonyms: ["execucao","execução","processos","andamento","linha do tempo","historico"] },
      { label: "Exceções", path: "/automacao/excecoes", synonyms: ["excecao","exceção","erro","pendencia","pendência","classificacao","ia"] },
      { label: "Auditoria", path: "/automacao/auditoria", synonyms: ["auditoria","log","registro","quem mudou","historico"] },

    ],
  },
  {
    label: "Onboarding",
    icon: GraduationCap,
    // Sem moduleKey: menu global, visível para todo usuário aprovado

    children: [
      { label: "Minha trilha", path: "/onboarding", synonyms: ["onboarding","treinamento","integracao","integração","trilha","aulas"] },
      { label: "Fluxos do Escritório", path: "/onboarding/fluxos", synonyms: ["fluxo","setores","manual","processo","passagem"] },
      { label: "Gerenciar Conteúdo", path: "/onboarding/gerenciar", synonyms: ["pendentes","validar","atribuir","trilha"] },
    ],
  },

  {
    label: "RH",
    icon: Users,
    moduleKey: "rh",
    adminOnly: true,
    children: [
      { group: "PESSOAS", label: "Colaboradores", path: "/rh/colaboradores" },
      { group: "PESSOAS", label: "Equipe", path: "/rh/equipe" },
      { group: "PESSOAS", label: "Diretório", path: "/rh/diretorio" },
      { group: "PESSOAS", label: "Organograma", path: "/rh/organograma" },
      { group: "TALENTOS", label: "Recrutamento", path: "/rh/recrutamento" },
      { group: "TALENTOS", label: "Vagas", path: "/rh/vagas" },
      { group: "TALENTOS", label: "Banco de Talentos", path: "/rh/banco-talentos" },
      { group: "TALENTOS", label: "Onboarding", path: "/rh/onboarding" },
      { group: "ROTINA", label: "Aniversários", path: "/rh/aniversarios" },
      { group: "ROTINA", label: "Férias e Ausências", path: "/rh/ferias-ausencias" },
      { group: "ROTINA", label: "Treinamentos", path: "/rh/treinamentos" },
      { group: "ROTINA", label: "Avaliação de Desempenho", path: "/rh/avaliacao-desempenho" },
      { group: "ROTINA", label: "Home Office", path: "/rh/home-office" },

    ],
  },

  {
    label: "Comunicação",
    icon: MessageSquare,
    moduleKey: "comunicacao",
    children: [
      { label: "Mensagens", path: "/comunicacao/mensagens" },
      { label: "Mural de Avisos", path: "/comunicacao/mural" },
    ],
  },
  { label: "OKRs e Metas", icon: Target, path: "/okrs", moduleKey: "okrs" },
  {
    label: "Gestão",
    icon: BarChart3,
    moduleKey: "gestao",
    adminOnly: true,
    children: [
      { label: "Relatórios de Produtividade", path: "/gestao/produtividade" },
      { label: "Produtividade dos Usuários", path: "/admin/produtividade" },
    ],
  },
  { label: "WhatsApp", icon: MessageCircle, path: "/whatsapp", moduleKey: "whatsapp" },
  { label: "Autenticador", icon: ShieldCheck, path: "/autenticador", moduleKey: "autenticador" },
  {
    label: "Utilidades",
    icon: Wrench,
    adminOnly: true,
    moduleKey: "utilidades",
    children: [
      { label: "QR Code", path: "/utilidades/qrcode" },
      { label: "Galeria de Eventos", path: "/utilidades/galeria" },
      { label: "Agenda", path: "/utilidades/agenda" },
      { label: "Sobre o Escritório", path: "/utilidades/sobre" },
      { label: "Solicitações Adm.", path: "/solicitacoes" },
      { label: "Copa/Cozinha", path: "/utilidades/copa-cozinha" },
      { label: "Parceiros/Fornecedores", path: "/utilidades/parceiros-fornecedores" },
      { label: "Reservas de Salas", path: "/utilidades/reservas-salas" },
      { label: "Controle de Patrimônio", path: "/utilidades/patrimonio" },
      { label: "Base de Conhecimento", path: "/utilidades/base-conhecimento" },
    ],
  },
  {
    label: "Integrações",
    icon: Plug,
    adminOnly: true,
    moduleKey: "integracoes",
    children: [
      { label: "Central", path: "/integracoes" },
      { label: "Autorizações MCP", path: "/integracoes/mcp", adminOnly: true },
      { label: "Tribunais (PJe/e-SAJ)", path: "/integracoes/tribunais" },
      { label: "Google Workspace", path: "/integracoes/google" },
      { label: "Contabilidade", path: "/integracoes/contabilidade" },
      { label: "Redes Sociais", path: "/integracoes/social" },
      { label: "E-mail Marketing", path: "/integracoes/email" },
      { label: "Assinatura Eletrônica", path: "/integracoes/assinaturas" },
    ],
  },
  { label: "Segurança", icon: Shield, path: "/seguranca", moduleKey: "seguranca" },
  {
    label: "Configurações",
    icon: Settings,
    moduleKey: "configuracoes",
    children: [
      { label: "Geral", path: "/configuracoes" },
      { label: "Identidade Visual / Papel Timbrado", path: "/configuracoes/identidade-visual" },
      { label: "API", path: "/configuracoes/api" },
    ],
  },
  {
    label: "Administração",
    icon: UserCog,
    adminOnly: true,
    children: [
      { label: "Painel Administrativo", path: "/admin/painel" },
      { label: "Gerenciar Usuários", path: "/admin/usuarios" },
      { label: "Perfis e Permissões", path: "/admin/seguranca/perfis" },
      { label: "Acesso ao Comercial", path: "/admin/comercial-access" },
      { label: "Logs de Auditoria", path: "/admin/logs" },
      { label: "Histórico de Uso", path: "/admin/historico-uso" },
      { label: "Custos de IA", path: "/admin/custos-ia" },
      { label: "Voz Sueli (áudios)", path: "/admin/voz-sueli" },
      { label: "Backup e Recuperação", path: "/admin/backup" },
      { label: "Integração SGP", path: "/admin/integracao-sgp" },
      { label: "Templates de Tarefas", path: "/admin/config-tarefas" },
      { label: "LGPD", path: "/admin/lgpd" },
      { label: "Gerenciar Solicitações", path: "/solicitacoes" },
      { label: "Configuração do Sistema", path: "/admin/configuracao-sistema" },
    ],
  },
];

export default function AppSidebar() {
  const location = useLocation();
  const { signOut, user } = useAuth();
  const { isAdmin } = useUserRole();
  const { profile } = useProfile();
  const { enabledModules } = useSystemModules();
  const { hasFinancialAccess } = useFinancialAccess();
  const { total: unreadInternal } = useUnreadMessages();
  const minhasTarefas = useContadorMinhasTarefas();
  const djenNovas = useDjenNovasCount();
  const [expandedSections, setExpandedSections] = useState<string[]>([]);
  // No celular o menu começa recolhido e recolhe a cada navegação; aberto, ele
  // ocupava 260px e empurrava o campo de mensagem/botão Enviar para fora da tela.
  const isMobileScreen = () => typeof window !== "undefined" && window.innerWidth < 768;
  const [collapsed, setCollapsed] = useState(isMobileScreen);
  useEffect(() => {
    if (isMobileScreen()) setCollapsed(true);
  }, [location.pathname]);
  const [searchQuery, setSearchQuery] = useState("");

  // Acesso ao menu Comercial é restrito: admins + usuários selecionados
  // pelo admin em /admin/comercial-access.
  const { hasComercialAccess } = useComercialAccess();

  const baseVisibleSections: NavSection[] = navSections.filter((s) => {
    if (s.adminOnly && !isAdmin) return false;
    if (s.moduleKey === "comercial" && !hasComercialAccess) return false;
    if (
      s.moduleKey &&
      s.moduleKey !== "comercial" &&
      !enabledModules.has(s.moduleKey)
    )
      return false;
    if (s.moduleKey === "financeiro" && !hasFinancialAccess) return false;
    return true;
  }).map(s => ({ ...s, children: s.children?.filter(c => (!c.adminOnly || isAdmin) && (!c.moduleKey || enabledModules.has(c.moduleKey))) }));

  // Filtro de busca: aplica sobre seções e children (case-insensitive,
  // sem acento). Quando há query, força expansão automática de seções
  // com filhos que casaram, para que o usuário visualize os resultados.
  const normalizeStr = (s: string) =>
    s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = normalizeStr(searchQuery.trim());

  const visibleSections = q
    ? baseVisibleSections
        .map((s) => {
          const sectionMatch = normalizeStr(s.label).includes(q);
          const filteredChildren = s.children?.filter((c) => {
            if (normalizeStr(c.label).includes(q)) return true;
            if (c.synonyms?.some((syn) => normalizeStr(syn).includes(q))) return true;
            return false;
          });
          if (sectionMatch) return s;
          if (filteredChildren && filteredChildren.length > 0) {
            return { ...s, children: filteredChildren };
          }
          return null;
        })
        .filter((s): s is NavSection => s !== null)
    : baseVisibleSections;


  const getActiveSection = () => {
    for (const section of visibleSections) {
      if (section.children?.some((c) => location.pathname === c.path || location.pathname.startsWith(c.path + "/"))) {
        return section.label;
      }
    }
    return null;
  };

  const activeSection = getActiveSection();

  const [expandedChildren, setExpandedChildren] = useState<string[]>([]);
  const toggleChild = (path: string) => {
    setExpandedChildren((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]
    );
  };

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

  // Quando há busca ativa, força todas as seções que sobraram a aparecer expandidas
  const isSectionExpanded = (label: string) =>
    q.length > 0 ? true : expandedSections.includes(label);

  const userName = profile?.full_name || user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Usuário";
  const initials = userName
    .split(" ")
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const renderChild = (child: NavChild) => {
    const isMensagens = child.path === "/comunicacao/mensagens";
    const activeChild = isActive(child.path) || location.pathname.startsWith(child.path + "/");
    const ChildIcon = child.icon;
    // Publicações vive em /publicacoes-dje ou /juridico/publicacoes (redirect legado)
    const isPublicacoes = child.path === "/publicacoes-dje" || child.path === "/juridico/publicacoes";
    const hasSub = !!child.subItems?.length;
    const subExpanded = hasSub && (expandedChildren.includes(child.path) || activeChild || q.length > 0);

    const link = (
      <Link
        key={child.path}
        to={hasSub ? child.subItems![0].path : child.path}
        onClick={hasSub ? () => toggleChild(child.path) : undefined}
        className={`group relative flex items-center gap-2 pl-3 pr-2 py-2 rounded-md text-[12px] transition-all duration-150 ${
          activeChild
            ? "bg-primary/10 text-primary font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-primary"
            : "text-sidebar-foreground/65 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent/30"
        }`}
      >
        {ChildIcon && <ChildIcon size={14} className={activeChild ? "text-primary" : "text-sidebar-foreground/50"} />}
        <span className="flex-1 min-w-0" title={child.label}>{child.label}</span>
        {child.advboxSync && (
          <span
            title="Dados sincronizados com ADVBOX"
            className="w-1.5 h-1.5 rounded-full bg-sidebar-primary/70 shrink-0"
          />
        )}
        {child.path === "/juridico/tarefas" && minhasTarefas.total > 0 && (
          <span
            title={`${minhasTarefas.atrasadas} atrasada(s) e ${minhasTarefas.hoje} para hoje`}
            className={`min-w-[18px] h-[18px] rounded-full text-white text-[10px] font-bold flex items-center justify-center px-1 leading-none ${minhasTarefas.atrasadas > 0 ? "bg-red-500" : "bg-amber-500"}`}
          >
            {minhasTarefas.total > 99 ? "99+" : minhasTarefas.total}
          </span>
        )}
        {isMensagens && unreadInternal > 0 && (
          <span className="min-w-[18px] h-[18px] rounded-full bg-green-500 text-white text-[10px] font-bold flex items-center justify-center px-1 leading-none">
            {unreadInternal > 99 ? "99+" : unreadInternal}
          </span>
        )}
        {isPublicacoes && djenNovas > 0 && (
          <span className="min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center px-1 leading-none">
            {djenNovas > 99 ? "99+" : djenNovas}
          </span>
        )}
        {hasSub && (
          <ChevronDown
            size={13}
            className={`shrink-0 transition-transform duration-200 ${subExpanded ? "rotate-0" : "-rotate-90"} ${
              activeChild ? "text-primary" : "text-sidebar-foreground/45"
            }`}
          />
        )}
      </Link>
    );

    if (!hasSub) return link;

    return (
      <div key={child.path}>
        {link}
        <div
          className={`grid transition-all duration-200 ease-out ${
            subExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
            <div className="ml-4 mt-1 mb-1 pl-3 border-l border-sidebar-border/60 space-y-1">
              {child.subItems!.map((sub) => {
                const SubIcon = sub.icon;
                const activeSub = location.pathname === sub.path;
                return (
                  <Link
                    key={sub.path}
                    to={sub.path}
                    className={`group relative flex items-center gap-2 pl-2.5 pr-2 py-[7px] rounded-md text-[12px] transition-all duration-150 ${
                      activeSub
                        ? "bg-primary/15 text-primary font-semibold border border-primary/25 before:absolute before:-left-[13px] before:top-1.5 before:bottom-1.5 before:w-[2px] before:rounded-full before:bg-primary"
                        : "text-sidebar-foreground/60 border border-transparent hover:border-sidebar-border/60 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent/25"
                    }`}
                  >
                    {SubIcon && <SubIcon size={13} className={activeSub ? "text-primary" : "text-sidebar-foreground/45"} />}
                    <span className="flex-1 min-w-0 truncate" title={sub.label}>{sub.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (

    <aside
      data-tour="sidebar"
      className={`sidebar-gradient flex flex-col h-screen sticky top-0 transition-all duration-300 ${
        collapsed ? "w-[72px]" : "w-[260px]"
      } shrink-0`}
    >
      {/* Logo + Collapse */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-sidebar-border">
        <img src={logo} alt="ScD Advocacia" className="w-10 h-10 rounded-lg object-cover shrink-0" />
        {!collapsed && (
          <div className="flex-1 overflow-hidden">
            <h1 className="text-sm font-bold text-sidebar-accent-foreground tracking-wide font-display">
              ScD Advocacia
            </h1>
            <p className="text-[10px] text-sidebar-foreground/60 uppercase tracking-widest">
              Intranet
            </p>
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="text-sidebar-foreground/40 hover:text-sidebar-foreground transition-colors shrink-0"
        >
          {collapsed ? <PanelLeft size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      {/* Search — input real que filtra a navegação por label */}
      {!collapsed && (
        <div className="px-3 pt-4 pb-2">
          <div className="flex items-center gap-2 bg-sidebar-accent/50 rounded-md px-2 py-1.5 focus-within:bg-sidebar-accent focus-within:ring-1 focus-within:ring-sidebar-primary/40 transition-colors">
            <Search size={14} className="text-sidebar-foreground/50 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar no menu..."
              className="flex-1 bg-transparent text-xs text-sidebar-foreground placeholder:text-sidebar-foreground/50 outline-none border-0"
              aria-label="Buscar no menu"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-sidebar-foreground/40 hover:text-sidebar-foreground text-[10px] px-1.5"
                aria-label="Limpar busca"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {visibleSections.map((section) => {
          const Icon = section.icon;
          const active = isSectionActive(section);
          const expanded = isSectionExpanded(section.label);

          if (section.path) {
            return (
              <Link
                key={section.label}
                to={section.path}
                title={collapsed ? section.label : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-[13px] font-medium transition-all duration-150 ${
                  active
                    ? "bg-sidebar-primary/15 text-sidebar-primary"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/40 hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon size={18} className={active ? "text-sidebar-primary" : ""} />
                {!collapsed && <span>{section.label}</span>}
              </Link>
            );
          }

          return (
            <div key={section.label}>
              <button
                onClick={() => toggleSection(section.label)}
                title={collapsed ? section.label : undefined}
                className={`relative flex items-center gap-3 w-full px-3 py-2.5 rounded-md text-[13px] font-medium transition-all duration-150 ${
                  active
                    ? "bg-sidebar-accent/50 text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/40 hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon size={18} className={active ? "text-sidebar-primary" : ""} />
                {!collapsed && (
                  <>
                    <span className="flex-1 text-left">{section.label}</span>
                    {section.label === "Comunicação" && unreadInternal > 0 && (
                      <span className="min-w-[18px] h-[18px] rounded-full bg-green-500 text-white text-[10px] font-bold flex items-center justify-center px-1 leading-none">
                        {unreadInternal > 99 ? "99+" : unreadInternal}
                      </span>
                    )}
                    {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </>
                )}
                {collapsed && section.label === "Comunicação" && unreadInternal > 0 && (
                  <span className="absolute top-1 right-1 min-w-[14px] h-[14px] rounded-full bg-green-500 text-white text-[9px] font-bold flex items-center justify-center px-1 leading-none">
                    {unreadInternal > 9 ? "9+" : unreadInternal}
                  </span>
                )}
              </button>
              {!collapsed && expanded && section.children && (
                <div className="ml-5 pl-4 border-l border-sidebar-border/50 mt-1 space-y-0.5">
                  {(() => {
                    // Agrupamento opcional (Jurídico usa groupOrder)
                    const useGroups = !!section.groupOrder && section.children!.some((c) => c.group);
                    if (!useGroups) {
                      return section.children!.map((child) => renderChild(child));
                    }
                    const order = section.groupOrder!;
                    const grouped = order
                      .map((g) => ({ group: g, items: section.children!.filter((c) => c.group === g) }))
                      .filter((x) => x.items.length > 0);
                    return (
                      <>
                        {grouped.map(({ group, items }, idx) => (
                          <div key={group} className={idx > 0 ? "mt-2" : ""}>
                            <div className="px-3 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/40">
                              {group}
                            </div>
                            {items.map((child) => renderChild(child))}
                          </div>
                        ))}
                        {section.footerNote && (
                          <div className="px-3 pt-2 mt-1 border-t border-sidebar-border/40 text-[10px] text-sidebar-foreground/45 flex items-center gap-1.5">
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-sidebar-primary/70" />
                            <span>{section.footerNote}</span>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          );
        })}
      </nav>


      {/* User + Logout */}
      <div data-tour="profile-area" className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3">
          <Link to="/perfil" className="shrink-0">
            <Avatar className="h-8 w-8">
              <AvatarImage src={profile?.avatar_url || undefined} />
              <AvatarFallback className="bg-sidebar-primary text-sidebar-primary-foreground text-xs font-bold">
                {initials}
              </AvatarFallback>
            </Avatar>
          </Link>
          {!collapsed && (
            <Link to="/perfil" className="flex-1 min-w-0">
              <p className="text-xs font-medium text-sidebar-accent-foreground truncate">{userName}</p>
              <p className="text-[10px] text-sidebar-foreground/50 truncate">{user?.email}</p>
            </Link>
          )}
          <button
            onClick={signOut}
            title="Sair"
            className="text-sidebar-foreground/40 hover:text-destructive transition-colors shrink-0"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
