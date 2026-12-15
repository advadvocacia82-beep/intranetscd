import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "@/hooks/useTheme";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import VerificarDocumento from "@/pages/VerificarDocumento";
import MarcarDocumentoCliente from "@/pages/documentos/MarcarDocumentoCliente";
import FinancialProtectedRoute from "@/components/auth/FinancialProtectedRoute";
import DespesasPessoais from "@/pages/financeiro/DespesasPessoais";
import IntegracaoClaude from "@/pages/financeiro/IntegracaoClaude";
import AppLayout from "@/components/layout/AppLayout";
import AuthPage from "@/pages/Auth";
import OAuthConsent from "@/pages/OAuthConsent";
import McpOperations from "@/pages/integracoes/McpOperations";
import ResetPassword from "@/pages/ResetPassword";
import Dashboard from "@/pages/Dashboard";
import NotFound from "@/pages/NotFound";
import Perfil from "@/pages/Perfil";


// Jurídico
import Prazos from "@/pages/juridico/Prazos";
import Sentencas from "@/pages/juridico/Sentencas";
import SentencaDetalhes from "@/pages/juridico/SentencaDetalhes";
import Tarefas from "@/pages/juridico/Tarefas";
import Calculadora from "@/pages/juridico/Calculadora";
// JuridicoAnalytics aposentado: rota /juridico/analytics agora redireciona para Business Intelligence
import BusinessIntelligence from "@/pages/juridico/BusinessIntelligence";
import DecisoesFavoraveis from "@/pages/juridico/DecisoesFavoraveis";
import DecisaoDetalhes from "@/pages/juridico/DecisaoDetalhes";
import DecisaoForm from "@/pages/juridico/DecisaoForm";
import Andamentos from "@/pages/juridico/Andamentos";
import PublicacoesDJE from "@/pages/PublicacoesDJE";
import PublicacoesDJEN from "@/pages/juridico/PublicacoesDJEN";
import ResumoTecnico from "@/pages/juridico/ResumoTecnico";
import InssAdministrativo from "@/pages/juridico/InssAdministrativo";
import InssJudicial from "@/pages/juridico/InssJudicial";
import InssJudicialProcesso from "@/pages/juridico/InssJudicialProcesso";
import ImplantacaoBeneficio from "@/pages/juridico/ImplantacaoBeneficio";

// IA
import PesquisaJurisprudencial from "@/pages/ia/PesquisaJurisprudencial";
import AssistenteIA from "@/pages/ia/AssistenteIA";
import AgentesIA from "@/pages/ia/AgentesIA";
import HumanizadorTexto from "@/pages/ia/HumanizadorTexto";
import TranscreverVideos from "@/pages/ia/TranscreverVideos";
import CadastrosSemanais from "@/pages/ia/CadastrosSemanais";
import AgenteChat from "@/pages/ia/AgenteChat";
import AgentUsageHistoryPage from "@/pages/ia/AgentUsageHistoryPage";
import RotaDoc from "@/pages/ia/RotaDoc";
import RotaDocFerramentas from "@/pages/documentos/RotaDocFerramentas";
import EditarPdf from "@/pages/documentos/EditarPdf";
import RotaDocPage from "@/pages/documentos/RotaDocPage";
import AtasReuniao from "@/pages/documentos/AtasReuniao";
import TactiqCallback from "@/pages/integracoes/TactiqCallback";
import IdentidadeVisual from "@/pages/admin/IdentidadeVisual";

// Automação de Fluxos
import AutomacaoDashboard from "@/pages/automacao/AutomacaoDashboard";
import FluxosLista from "@/pages/automacao/FluxosLista";
import ModelosFluxos from "@/pages/automacao/ModelosFluxos";
import FlowEditor from "@/pages/automacao/FlowEditor";
import ExcecoesAutomacao from "@/pages/automacao/ExcecoesAutomacao";
import ExecucoesAutomacao from "@/pages/automacao/ExecucoesAutomacao";
import AuditoriaAutomacao from "@/pages/automacao/AuditoriaAutomacao";

// Financeiro
import Financeiro from "@/pages/financeiro/Financeiro";
import FinanceiroLegado from "@/pages/financeiro/FinanceiroLegado";
import ContasPagar from "@/pages/financeiro/ContasPagar";
import ContasReceber from "@/pages/financeiro/ContasReceber";
import FluxoCaixa from "@/pages/financeiro/FluxoCaixa";
import CentrosCusto from "@/pages/financeiro/CentrosCusto";
import GestaoCobrancas from "@/pages/financeiro/GestaoCobrancas";
import RelatoriosFinanceiros from "@/pages/financeiro/RelatoriosFinanceiros";
import FaturamentoPorCliente from "@/pages/financeiro/FaturamentoPorCliente";
import ContratosFinanceiro from "@/pages/financeiro/ContratosFinanceiro";
import NotasFiscais from "@/pages/financeiro/NotasFiscais";
import AcordosJudiciais from "@/pages/financeiro/AcordosJudiciais";
import AgendaFinanceiro from "@/pages/financeiro/AgendaFinanceiro";
import TimeSheet from "@/pages/financeiro/TimeSheet";
import CustasDespesas from "@/pages/financeiro/CustasDespesas";
import Faturamento from "@/pages/financeiro/Faturamento";
import FaturaGerar from "@/pages/financeiro/FaturaGerar";
import FaturaDetalhe from "@/pages/financeiro/FaturaDetalhe";
import LancamentoDespesas from "@/pages/financeiro/LancamentoDespesas";
import RpvPage from "@/pages/financeiro/Rpv";
import PrecatorioPage from "@/pages/financeiro/Precatorio";
import CobrancasAsaas from "@/pages/financeiro/CobrancasAsaas";
import SyncAdvbox from "@/pages/financeiro/SyncAdvbox";
import LancamentosFinanceiros from "@/pages/financeiro/LancamentosFinanceiros";
import Lancamentos from "@/pages/financeiro/Lancamentos";
import ImportarFinanceiro from "@/pages/financeiro/ImportarFinanceiro";
import ProjecaoFluxo from "@/pages/financeiro/ProjecaoFluxo";
import RelatorioPorCliente from "@/pages/financeiro/RelatorioPorCliente";
import PainelAdvbox from "@/pages/financeiro/PainelAdvbox";
import VisaoPorClientePage from "@/pages/financeiro/VisaoPorClientePage";
import AuditoriaAdvbox from "@/pages/financeiro/AuditoriaAdvbox";
import TransacoesPage from "@/pages/financeiro/TransacoesPage";
import Inadimplencia from "@/pages/financeiro/Inadimplencia";
import PrecatoriosRpv from "@/pages/financeiro/PrecatoriosRpv";
import OnboardingHome from "@/pages/onboarding/OnboardingHome";
import AulaView from "@/pages/onboarding/AulaView";
import FluxosEscritorio from "@/pages/onboarding/FluxosEscritorio";
import GerenciarOnboarding from "@/pages/onboarding/GerenciarOnboarding";

import RelatorioGerencial from "@/pages/financeiro/RelatorioGerencial";
import Manual from "@/pages/Manual";
import ManualFinanceiroPage from "@/pages/financeiro/ManualFinanceiroPage";

// CRM
import Clientes from "@/pages/crm/Clientes";
import ClienteDetalhes from "@/pages/crm/ClienteDetalhes";
import Oportunidades from "@/pages/crm/Oportunidades";
import Leads from "@/pages/crm/Leads";
import Pipeline from "@/pages/crm/Pipeline";
import AgentesCrmIA from "@/pages/crm/AgentesIA";

// Comercial
import ComercialPipeline from "@/pages/comercial/PipelinePage";
import ComercialCrmPipeline from "@/pages/comercial/CrmPipelinePage";
import ComercialDashboard from "@/pages/comercial/DashboardPage";
import ComercialAutomacoes from "@/pages/comercial/AutomacoesPage";
import ComercialWhatsApp from "@/pages/comercial/ComercialWhatsApp";
import ComercialWhatsAppConfiguracoes from "@/pages/comercial/ComercialWhatsAppConfiguracoes";
import AgentesAutomacao from "@/pages/automacao/AgentesAutomacao";

// Gestão
import RelatoriosProdutividade from "@/pages/gestao/RelatoriosProdutividade";

// Dashboards
import DashboardComercial from "@/pages/dashboard/DashboardComercial";
import DashboardExecutivo from "@/pages/dashboard/DashboardExecutivo";

// RH
import Equipe from "@/pages/rh/Equipe";
import Recrutamento from "@/pages/rh/Recrutamento";
import Treinamentos from "@/pages/rh/Treinamentos";
import Aniversarios from "@/pages/rh/Aniversarios";
import Colaboradores from "@/pages/rh/Colaboradores";
import Vagas from "@/pages/rh/Vagas";
import BancoTalentos from "@/pages/rh/BancoTalentos";
import Onboarding from "@/pages/rh/Onboarding";
import Organograma from "@/pages/rh/Organograma";
import Diretorio from "@/pages/rh/Diretorio";
import AvaliacaoDesempenho from "@/pages/rh/AvaliacaoDesempenho";
import CicloDetalhes from "@/pages/rh/CicloDetalhes";
import ResponderAvaliacao from "@/pages/rh/ResponderAvaliacao";
import CriarCiclo from "@/pages/rh/CriarCiclo";
import FeriasAusencias from "@/pages/rh/FeriasAusencias";
import HomeOffice from "@/pages/rh/HomeOffice";

// Comunicação
import Mensagens from "@/pages/comunicacao/Mensagens";
import Mural from "@/pages/comunicacao/Mural";
import Portal from "@/pages/comunicacao/Portal";

// Viabilidade Jurídica
import Viabilidade from "@/pages/viabilidade/Viabilidade";
import ViabilidadeNovo from "@/pages/viabilidade/ViabilidadeNovo";

// Solicitações Administrativas
import SolicitacoesAdmin from "@/pages/utilidades/SolicitacoesAdmin";
import CopaCozinha from "@/pages/utilidades/CopaCozinha";
import ParceirosFornecedores from "@/pages/utilidades/ParceirosFornecedores";
import ReservasSalas from "@/pages/utilidades/ReservasSalas";
import Patrimonio from "@/pages/utilidades/Patrimonio";
import BaseConhecimento from "@/pages/utilidades/BaseConhecimento";

// Documentos
import Templates from "@/pages/documentos/Templates";
import Biblioteca from "@/pages/documentos/Biblioteca";
import ContratosHonorarios from "@/pages/documentos/ContratosHonorarios";
import Procuracoes from "@/pages/documentos/Procuracoes";
import JusticaGratuita from "@/pages/documentos/JusticaGratuita";
import Substabelecimentos from "@/pages/documentos/Substabelecimentos";
import TemplatesContratos from "@/pages/documentos/TemplatesContratos";
import RecibosNotas from "@/pages/documentos/RecibosNotas";
import CartasNotificacoes from "@/pages/documentos/CartasNotificacoes";
import TermosAcordo from "@/pages/documentos/TermosAcordo";

// Modelos de Documentos
import ModelosLayout from "@/pages/modelos/ModelosLayout";
import MeusModelos from "@/pages/modelos/MeusModelos";
import BibliotecaPublica from "@/pages/modelos/BibliotecaPublica";
import DocumentosGerados from "@/pages/modelos/DocumentosGerados";
import EditorModelo from "@/pages/modelos/EditorModelo";
import GerarDocumento from "@/pages/modelos/GerarDocumento";
import VariaveisMapeamento from "@/pages/modelos/VariaveisMapeamento";
import UploadModelo from "@/pages/modelos/UploadModelo";


// Admin
import AdminUsers from "@/pages/admin/AdminUsers";
import PortalAdmin from "@/pages/admin/PortalAdmin";
import AdminPainel from "@/pages/admin/AdminPainel";
import AdminLogs from "@/pages/admin/AdminLogs";
import AdminPerfis from "@/pages/admin/AdminPerfis";
import IntegracaoSGP from "@/pages/admin/IntegracaoSGP";
import ConfigTarefas from "@/pages/admin/ConfigTarefas";
import HistoricoUso from "@/pages/admin/HistoricoUso";
import CustosIA from "@/pages/admin/CustosIA";
import VozSueli from "@/pages/admin/VozSueli";
import BackupRecuperacao from "@/pages/admin/BackupRecuperacao";
import ConfiguracaoSistema from "@/pages/admin/ConfiguracaoSistema";
import ProdutividadeUsuarios from "@/pages/admin/ProdutividadeUsuarios";
import ComercialAccess from "@/pages/admin/ComercialAccess";

// Projetos & OKRs
import ProjetosDashboard from "@/pages/projetos/ProjetosDashboard";
import ProjetoDetalhes from "@/pages/projetos/ProjetoDetalhes";
import MinhasTarefas from "@/pages/projetos/MinhasTarefas";
import OKRsDashboard from "@/pages/projetos/OKRsDashboard";

// Utilidades
import QRCodeGenerator from "@/pages/utilidades/QRCodeGenerator";
import CorretorPortugues from "@/pages/ia/CorretorPortugues";
import GaleriaEventos from "@/pages/utilidades/GaleriaEventos";
import SobreEscritorio from "@/pages/utilidades/SobreEscritorio";
import AgendaCalendario from "@/pages/utilidades/AgendaCalendario";
import CentralIntegracoes from "@/pages/integracoes/CentralIntegracoes";
import RedesSociais from "@/pages/integracoes/RedesSociais";
import EmailMarketing from "@/pages/integracoes/EmailMarketing";
import AssinaturaEletronica from "@/pages/integracoes/AssinaturaEletronica";
import Tribunais from "@/pages/integracoes/Tribunais";
import GoogleWorkspace from "@/pages/integracoes/GoogleWorkspace";
import Contabilidade from "@/pages/integracoes/Contabilidade";
import ApiConfig from "@/pages/integracoes/ApiConfig";
import Seguranca from "@/pages/Seguranca";
import LgpdAdmin from "@/pages/admin/LgpdAdmin";
import Configuracoes from "@/pages/Configuracoes";
import Autenticador from "@/pages/Autenticador";
import ComercialRoute from "@/components/auth/ComercialRoute";
import WhatsAppEscritorio from "@/pages/whatsapp/WhatsAppEscritorio";
import DiagnosticoZapi from "@/pages/whatsapp/Diagnostico";
import GoogleCallback from "@/pages/auth/GoogleCallback";
import GoogleDriveCallback from "@/pages/auth/GoogleDriveCallback";
import ArquivosEscritorio from "@/pages/arquivos/ArquivosEscritorio";
import Formularios from "@/pages/documentos/Formularios";
import Avaliacoes from "@/pages/documentos/Avaliacoes";
import AvaliacaoPublica from "@/pages/publico/AvaliacaoPublica";
import SatisfacaoPublica from "@/pages/publico/SatisfacaoPublica";
import FormularioPublico from "@/pages/publico/FormularioPublico";

// ADVBOX
import AdvboxClientes from "@/pages/advbox/AdvboxClientes";
import AdvboxProcessos from "@/pages/advbox/AdvboxProcessos";
import AdvboxProcessoDetalhes from "@/pages/advbox/AdvboxProcessoDetalhes";
import AdvboxAniversariantes from "@/pages/advbox/AdvboxAniversariantes";
import AdvboxMovimentacoes from "@/pages/advbox/AdvboxMovimentacoes";
import AdvboxTransacoes from "@/pages/advbox/AdvboxTransacoes";
import AdvboxTarefas from "@/pages/advbox/AdvboxTarefas";

// Portal do Cliente (externo)
import PortalLogin from "@/pages/portal/PortalLogin";
import PortalCadastro from "@/pages/portal/PortalCadastro";
import PortalRedefinirSenha from "@/pages/portal/PortalRedefinirSenha";
import PortalLayout from "@/pages/portal/PortalLayout";
import PortalProcessos from "@/pages/portal/PortalProcessos";
import PortalDocumentos from "@/pages/portal/PortalDocumentos";
import PortalMensagens from "@/pages/portal/PortalMensagens";
import PortalPerfil from "@/pages/portal/PortalPerfil";
import PortalAlterarSenha from "@/pages/portal/PortalAlterarSenha";
import PortalProcessoDetalhes from "@/pages/portal/PortalProcessoDetalhes";
import PortalHome from "@/pages/portal/PortalHome";
import ClientProtectedRoute from "@/components/auth/ClientProtectedRoute";

// Portal do Cliente (admin — nova estrutura)
import PortalAdminLayout from "@/pages/portal-admin/PortalAdminLayout";
import PortalAdminVisaoGeral from "@/pages/portal-admin/VisaoGeral";
import PortalAdminClientes from "@/pages/portal-admin/Clientes";
import PortalAdminProcessos from "@/pages/portal-admin/ProcessosVinculados";
import PortalAdminConvites from "@/pages/portal-admin/ConvitesLinks";
import PortalAdminAtualizacoes from "@/pages/portal-admin/AtualizacoesEnviadas";
import PortalAdminMensagens from "@/pages/portal-admin/MensagensClientes";
import PortalAdminDocumentos from "@/pages/portal-admin/DocumentosAdmin";
import PortalAdminConfiguracoes from "@/pages/portal-admin/ConfiguracoesPortal";
import PortalAdminLogs from "@/pages/portal-admin/LogsPortal";
import { useParams, Navigate as RRNavigate } from "react-router-dom";

function PortalProcessoRedirect() {
  const { id } = useParams();
  return <RRNavigate to={`/portal-cliente/processo/${id}`} replace />;
}


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      staleTime: 1000 * 60 * 5,
      retry: 1,
    },
  },
});

const App = () => (
  <ErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public */}
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
              <Route path="/verificar/:codigo" element={<VerificarDocumento />} />
              <Route path="/auth/reset-password" element={<ResetPassword />} />
              <Route path="/auth/google/callback" element={<GoogleCallback />} />
              <Route path="/auth/google/drive/callback" element={<GoogleDriveCallback />} />
              <Route path="/integracoes/tactiq/callback" element={<TactiqCallback />} />

              {/* Protected */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<Dashboard />} />
                <Route path="/perfil" element={<Perfil />} />

                {/* Jurídico (unificado com ADVBOX API) */}
                <Route path="/juridico/clientes" element={<AdvboxClientes />} />
                <Route path="/juridico/processos" element={<AdvboxProcessos />} />
                <Route path="/juridico/processos/:id" element={<AdvboxProcessoDetalhes />} />
                <Route path="/juridico/andamentos" element={<Andamentos />} />
                <Route path="/publicacoes-dje" element={<PublicacoesDJE />} />
                <Route path="/juridico/prazos" element={<Prazos />} />
                <Route path="/juridico/sentencas" element={<Sentencas />} />
                <Route path="/juridico/sentencas/:id" element={<SentencaDetalhes />} />
                <Route path="/juridico/tarefas" element={<Tarefas />} />
                <Route path="/juridico/publicacoes" element={<PublicacoesDJEN />} />
                <Route path="/juridico/movimentacoes" element={<AdvboxMovimentacoes />} />
                <Route path="/juridico/aniversariantes" element={<AdvboxAniversariantes />} />
                <Route path="/juridico/transacoes" element={<AdvboxTransacoes />} />
                <Route path="/juridico/calculadora" element={<Calculadora />} />
                <Route path="/juridico/business-intelligence" element={<BusinessIntelligence />} />
                {/* Alias legado: /juridico/analytics → BI */}
                <Route path="/juridico/analytics" element={<Navigate to="/juridico/business-intelligence" replace />} />
                <Route path="/juridico/resumo" element={<ResumoTecnico />} />
                <Route path="/juridico/decisoes-favoraveis" element={<DecisoesFavoraveis />} />
                <Route path="/juridico/decisoes-favoraveis/nova" element={<DecisaoForm />} />
                <Route path="/juridico/decisoes-favoraveis/:id" element={<DecisaoDetalhes />} />
                <Route path="/juridico/decisoes-favoraveis/:id/editar" element={<DecisaoForm />} />
                <Route path="/juridico/inss-administrativo" element={<InssAdministrativo />} />
                <Route path="/juridico/inss-judicial" element={<InssJudicial />} />
                <Route path="/juridico/inss-judicial/:id" element={<InssJudicialProcesso />} />
                <Route path="/juridico/implantacao-beneficio" element={<ImplantacaoBeneficio />} />

                {/* IA */}
                <Route path="/ia/pesquisa-jurisprudencial" element={<PesquisaJurisprudencial />} />
                <Route path="/ia/assistente" element={<AssistenteIA />} />
                <Route path="/ia/agentes" element={<AgentesIA />} />
                <Route path="/ia/humanizador" element={<HumanizadorTexto />} />
                <Route path="/ia/transcrever" element={<TranscreverVideos />} />
                <Route path="/ia/cadastros-semanais" element={<CadastrosSemanais />} />
                <Route path="/automacao/agentes" element={<AgentesAutomacao />} />
                <Route path="/ia/agentes/historico" element={<AgentUsageHistoryPage />} />
                <Route path="/ia/agentes/:agentId" element={<AgenteChat />} />
                <Route path="/ia/rotadoc" element={<RotaDoc />} />
                <Route path="/tools/rotadoc" element={<RotaDoc />} />
                {/* Legacy redirects (kept for backward compatibility) */}
                <Route path="/ia/agentes/pesquisa-jurisprudencial" element={<PesquisaJurisprudencial />} />

                {/* Financeiro - Protected */}
                <Route path="/financeiro" element={<FinancialProtectedRoute><VisaoPorClientePage /></FinancialProtectedRoute>} />
                <Route path="/financeiro/transacoes" element={<FinancialProtectedRoute><TransacoesPage /></FinancialProtectedRoute>} />
                <Route path="/financeiro/despesa-pessoal" element={<FinancialProtectedRoute><DespesasPessoais /></FinancialProtectedRoute>} />
                <Route path="/financeiro/integracao-claude" element={<FinancialProtectedRoute><IntegracaoClaude /></FinancialProtectedRoute>} />
                <Route path="/financeiro/painel" element={<FinancialProtectedRoute><Financeiro /></FinancialProtectedRoute>} />
                <Route path="/financeiro/painel-advbox" element={<FinancialProtectedRoute><PainelAdvbox /></FinancialProtectedRoute>} />
                <Route path="/financeiro/legado" element={<Navigate to="/financeiro" replace />} />
                <Route path="/financeiro/pagar" element={<FinancialProtectedRoute><ContasPagar /></FinancialProtectedRoute>} />
                <Route path="/financeiro/receber" element={<FinancialProtectedRoute><ContasReceber /></FinancialProtectedRoute>} />
                <Route path="/financeiro/fluxo-caixa" element={<FinancialProtectedRoute><FluxoCaixa /></FinancialProtectedRoute>} />
                <Route path="/financeiro/centros-custo" element={<FinancialProtectedRoute><CentrosCusto /></FinancialProtectedRoute>} />
                <Route path="/financeiro/cobrancas" element={<FinancialProtectedRoute><CobrancasAsaas /></FinancialProtectedRoute>} />
                <Route path="/financeiro/cobrancas-advbox" element={<FinancialProtectedRoute><GestaoCobrancas /></FinancialProtectedRoute>} />
                <Route path="/financeiro/inadimplencia" element={<FinancialProtectedRoute><Inadimplencia /></FinancialProtectedRoute>} />
                <Route path="/financeiro/precatorios-rpv" element={<Navigate to="/financeiro/precatorios-rpv/precatorios" replace />} />
                <Route path="/financeiro/precatorios-rpv/:categoria" element={<FinancialProtectedRoute><PrecatoriosRpv /></FinancialProtectedRoute>} />
                <Route path="/financeiro/relatorio-gerencial" element={<FinancialProtectedRoute><RelatorioGerencial /></FinancialProtectedRoute>} />
                <Route path="/financeiro/relatorios" element={<FinancialProtectedRoute><RelatoriosFinanceiros /></FinancialProtectedRoute>} />
                <Route path="/financeiro/faturamento-cliente" element={<FinancialProtectedRoute><FaturamentoPorCliente /></FinancialProtectedRoute>} />
                <Route path="/financeiro/contratos" element={<FinancialProtectedRoute><ContratosFinanceiro /></FinancialProtectedRoute>} />
                <Route path="/financeiro/notas-fiscais" element={<FinancialProtectedRoute><NotasFiscais /></FinancialProtectedRoute>} />
                <Route path="/financeiro/acordos-judiciais" element={<FinancialProtectedRoute><AcordosJudiciais /></FinancialProtectedRoute>} />
                <Route path="/financeiro/agenda" element={<FinancialProtectedRoute><AgendaFinanceiro /></FinancialProtectedRoute>} />
                <Route path="/financeiro/time-sheet" element={<FinancialProtectedRoute><TimeSheet /></FinancialProtectedRoute>} />
                <Route path="/financeiro/custas-despesas" element={<FinancialProtectedRoute><CustasDespesas /></FinancialProtectedRoute>} />
                <Route path="/financeiro/faturamento" element={<FinancialProtectedRoute><Faturamento /></FinancialProtectedRoute>} />
                <Route path="/financeiro/faturamento/gerar" element={<FinancialProtectedRoute><FaturaGerar /></FinancialProtectedRoute>} />
                <Route path="/financeiro/faturamento/:id" element={<FinancialProtectedRoute><FaturaDetalhe /></FinancialProtectedRoute>} />
                <Route path="/financeiro/lancamento-despesas" element={<FinancialProtectedRoute><Lancamentos /></FinancialProtectedRoute>} />
                <Route path="/financeiro/rpv" element={<FinancialProtectedRoute><RpvPage /></FinancialProtectedRoute>} />
                <Route path="/financeiro/precatorio" element={<FinancialProtectedRoute><PrecatorioPage /></FinancialProtectedRoute>} />
                <Route path="/financeiro/precatorios" element={<FinancialProtectedRoute><PrecatorioPage /></FinancialProtectedRoute>} />
                <Route path="/financeiro/asaas" element={<FinancialProtectedRoute><CobrancasAsaas /></FinancialProtectedRoute>} />
                <Route path="/financeiro/sync-advbox" element={<FinancialProtectedRoute><SyncAdvbox /></FinancialProtectedRoute>} />
                <Route path="/financeiro/lancamentos" element={<FinancialProtectedRoute><Lancamentos /></FinancialProtectedRoute>} />

                {/* Onboarding */}
                <Route path="/onboarding" element={<OnboardingHome />} />
                <Route path="/onboarding/aula/:slug" element={<AulaView />} />
                <Route path="/onboarding/fluxos" element={<FluxosEscritorio />} />
                <Route path="/onboarding/gerenciar" element={<GerenciarOnboarding />} />

                {/* Automação de Fluxos */}
                <Route path="/automacao" element={<AutomacaoDashboard />} />
                <Route path="/automacao/fluxos" element={<FluxosLista />} />
                <Route path="/automacao/modelos" element={<ModelosFluxos />} />
                <Route path="/automacao/fluxos/:id" element={<FlowEditor />} />
                <Route path="/automacao/excecoes" element={<ExcecoesAutomacao />} />
                <Route path="/automacao/execucoes" element={<ExecucoesAutomacao />} />
                <Route path="/automacao/auditoria" element={<AuditoriaAutomacao />} />



                <Route path="/financeiro/auditoria" element={<FinancialProtectedRoute><AuditoriaAdvbox /></FinancialProtectedRoute>} />
                <Route path="/financeiro/importar" element={<FinancialProtectedRoute><ImportarFinanceiro /></FinancialProtectedRoute>} />
                <Route path="/financeiro/relatorio-clientes" element={<FinancialProtectedRoute><RelatorioPorCliente /></FinancialProtectedRoute>} />
                <Route path="/financeiro/projecao" element={<FinancialProtectedRoute><ProjecaoFluxo /></FinancialProtectedRoute>} />
                <Route path="/financeiro/lancamentos-legado" element={<FinancialProtectedRoute><LancamentosFinanceiros /></FinancialProtectedRoute>} />
                <Route path="/financeiro/manual" element={<FinancialProtectedRoute><ManualFinanceiroPage /></FinancialProtectedRoute>} />
                <Route path="/manual" element={<Manual />} />

                {/* CRM */}
                <Route path="/crm/clientes" element={<Clientes />} />
                <Route path="/crm/clientes/:id" element={<ClienteDetalhes />} />
                <Route path="/crm/oportunidades" element={<Oportunidades />} />
                <Route path="/crm/leads" element={<Leads />} />
                <Route path="/crm/pipeline" element={<Pipeline />} />
                <Route path="/crm/agentes-ia" element={<AgentesCrmIA />} />

                {/* Comercial */}
                <Route element={<ComercialRoute />}>
                  <Route path="/comercial" element={<Navigate to="/comercial/whatsapp" replace />} />
                  <Route path="/comercial/whatsapp" element={<ComercialWhatsApp />} />
                  <Route path="/comercial/whatsapp/configuracoes" element={<ComercialWhatsAppConfiguracoes />} />
                  <Route path="/comercial/crm" element={<ComercialCrmPipeline />} />
                  <Route path="/comercial/agenda" element={<AgendaCalendario />} />
                  <Route path="/comercial/automacoes" element={<ComercialAutomacoes />} />
                  <Route path="/comercial/pipeline" element={<ComercialPipeline />} />
                  <Route path="/comercial/dashboard" element={<ComercialDashboard />} />
                </Route>

                {/* Gestão */}
                <Route path="/gestao/produtividade" element={<RelatoriosProdutividade />} />

                {/* Dashboards */}
                <Route path="/dashboard/comercial" element={<DashboardComercial />} />
                <Route path="/dashboard/executivo" element={<DashboardExecutivo />} />

                {/* RH */}
                <Route path="/rh/equipe" element={<Equipe />} />
                <Route path="/rh/recrutamento" element={<Recrutamento />} />
                <Route path="/rh/treinamentos" element={<Treinamentos />} />
                <Route path="/rh/aniversarios" element={<Aniversarios />} />
                <Route path="/rh/colaboradores" element={<Colaboradores />} />
                <Route path="/rh/vagas" element={<Vagas />} />
                <Route path="/rh/banco-talentos" element={<BancoTalentos />} />
                <Route path="/rh/onboarding" element={<Onboarding />} />
                <Route path="/rh/organograma" element={<Organograma />} />
                <Route path="/rh/diretorio" element={<Diretorio />} />
                <Route path="/rh/avaliacao-desempenho" element={<AvaliacaoDesempenho />} />
                <Route path="/rh/avaliacao-desempenho/criar-ciclo" element={<CriarCiclo />} />
                <Route path="/rh/avaliacao-desempenho/ciclo/:id" element={<CicloDetalhes />} />
                <Route path="/rh/avaliacao-desempenho/responder/:avaliacaoId" element={<ResponderAvaliacao />} />
                <Route path="/rh/ferias-ausencias" element={<FeriasAusencias />} />
                <Route path="/rh/home-office" element={<HomeOffice />} />

                {/* Comunicação */}
                <Route path="/comunicacao/mensagens" element={<Mensagens />} />
                <Route path="/viabilidade" element={<Viabilidade />} />
                <Route path="/viabilidade/novo" element={<ViabilidadeNovo />} />
                <Route path="/comunicacao/mural" element={<Mural />} />
                <Route path="/comunicacao/portal" element={<Portal />} />

                {/* Documentos */}
                <Route path="/documentos/rotadoc" element={<Navigate to="/documentos/rotadoc/ferramentas" replace />} />
                <Route path="/rotadoc" element={<Navigate to="/documentos/rotadoc/ferramentas" replace />} />
                <Route path="/documentos/rotadoc/processar" element={<RotaDocPage />} />

                <Route path="/documentos/rotadoc/ferramentas" element={<RotaDocFerramentas />} />
                <Route path="/documentos/rotadoc/editar" element={<EditarPdf />} />
                <Route path="/documentos/rotadoc/marcar-cliente" element={<MarcarDocumentoCliente />} />
                <Route path="/documentos/atas-reuniao" element={<AtasReuniao />} />
                <Route path="/configuracoes/identidade-visual" element={<IdentidadeVisual />} />
                <Route path="/documentos/templates" element={<Templates />} />
                <Route path="/documentos/biblioteca" element={<Biblioteca />} />
                <Route path="/documentos/contratos" element={<ContratosHonorarios />} />
                <Route path="/documentos/procuracoes" element={<Procuracoes />} />
                <Route path="/documentos/justica-gratuita" element={<JusticaGratuita />} />
                <Route path="/documentos/substabelecimentos" element={<Substabelecimentos />} />
                <Route path="/documentos/templates-contratos" element={<TemplatesContratos />} />
                <Route path="/documentos/recibos-notas" element={<RecibosNotas />} />
                <Route path="/documentos/cartas-notificacoes" element={<CartasNotificacoes />} />
                <Route path="/documentos/termos-acordo" element={<TermosAcordo />} />

                {/* Modelos de Documentos */}
                <Route path="/modelos" element={<ModelosLayout />}>
                  <Route index element={<MeusModelos />} />
                  <Route path="publicos" element={<BibliotecaPublica />} />
                  <Route path="gerados" element={<DocumentosGerados />} />
                  <Route path="variaveis" element={<VariaveisMapeamento />} />
                  <Route path="upload" element={<UploadModelo />} />

                </Route>
                <Route path="/modelos/editor/:id" element={<EditorModelo />} />
                <Route path="/modelos/gerar" element={<GerarDocumento />} />
                <Route path="/modelos/gerar/:templateId" element={<GerarDocumento />} />

                {/* Arquivos do Escritório */}
                <Route path="/documentos/arquivos-escritorio" element={<ArquivosEscritorio />} />
                <Route path="/arquivos-escritorio" element={<Navigate to="/documentos/arquivos-escritorio" replace />} />

                 {/* Formulários de captação */}
                <Route path="/documentos/formularios" element={<Formularios />} />

                {/* Avaliações de clientes */}
                <Route path="/documentos/avaliacoes" element={<Avaliacoes />} />

                {/* Admin */}
                <Route path="/admin/usuarios" element={<AdminUsers />} />
                <Route path="/admin/portal-cliente" element={<Navigate to="/portal-admin" replace />} />
                <Route path="/portal-admin" element={<PortalAdminLayout />}>
                  <Route index element={<PortalAdminVisaoGeral />} />
                  <Route path="clientes" element={<PortalAdminClientes />} />
                  <Route path="processos" element={<PortalAdminProcessos />} />
                  <Route path="convites" element={<PortalAdminConvites />} />
                  <Route path="atualizacoes" element={<PortalAdminAtualizacoes />} />
                  <Route path="mensagens" element={<PortalAdminMensagens />} />
                  <Route path="documentos" element={<PortalAdminDocumentos />} />
                  <Route path="configuracoes" element={<PortalAdminConfiguracoes />} />
                  <Route path="logs" element={<PortalAdminLogs />} />
                </Route>
                <Route path="/admin/painel" element={<AdminPainel />} />
                <Route path="/admin/logs" element={<AdminLogs />} />
                <Route path="/admin/seguranca/perfis" element={<AdminPerfis />} />
                <Route path="/admin/integracao-sgp" element={<IntegracaoSGP />} />
                <Route path="/admin/config-tarefas" element={<ConfigTarefas />} />
                <Route path="/admin/lgpd" element={<LgpdAdmin />} />
                <Route path="/admin/historico-uso" element={<HistoricoUso />} />
                <Route path="/admin/custos-ia" element={<CustosIA />} />
                <Route path="/admin/voz-sueli" element={<VozSueli />} />
                <Route path="/admin/backup" element={<BackupRecuperacao />} />
                <Route path="/admin/configuracao-sistema" element={<ConfiguracaoSistema />} />
                <Route path="/admin/produtividade" element={<ProdutividadeUsuarios />} />
                <Route path="/admin/comercial-access" element={<ComercialAccess />} />

                {/* Projetos & OKRs */}
                <Route path="/projetos" element={<ProjetosDashboard />} />
                <Route path="/projetos/:id" element={<ProjetoDetalhes />} />
                <Route path="/projetos/minhas-tarefas" element={<MinhasTarefas />} />
                <Route path="/okrs" element={<OKRsDashboard />} />

                {/* Solicitações */}
                <Route path="/solicitacoes" element={<SolicitacoesAdmin />} />

                {/* Copa/Cozinha */}
                <Route path="/utilidades/copa-cozinha" element={<CopaCozinha />} />

                {/* Parceiros e Fornecedores */}
                <Route path="/utilidades/parceiros-fornecedores" element={<ParceirosFornecedores />} />

                {/* Reservas de Salas */}
                <Route path="/utilidades/reservas-salas" element={<ReservasSalas />} />

                {/* Patrimônio */}
                <Route path="/utilidades/patrimonio" element={<Patrimonio />} />

                {/* Base de Conhecimento */}
                <Route path="/utilidades/base-conhecimento" element={<BaseConhecimento />} />

                {/* Others */}
                <Route path="/autenticador" element={<Autenticador />} />
                <Route path="/whatsapp" element={<WhatsAppEscritorio />} />
                <Route path="/whatsapp/diagnostico" element={<DiagnosticoZapi />} />
                <Route path="/utilidades/qrcode" element={<QRCodeGenerator />} />
                <Route path="/gerador-qrcode" element={<QRCodeGenerator />} />
                <Route path="/corretor-portugues" element={<CorretorPortugues />} />
                <Route path="/utilidades/galeria" element={<GaleriaEventos />} />
                <Route path="/utilidades/agenda" element={<AgendaCalendario />} />
                <Route path="/utilidades/sobre" element={<SobreEscritorio />} />
                <Route path="/integracoes" element={<CentralIntegracoes />} />
                <Route path="/integracoes/mcp" element={<McpOperations />} />
                <Route path="/integracoes/social" element={<RedesSociais />} />
                <Route path="/integracoes/email" element={<EmailMarketing />} />
                <Route path="/integracoes/assinaturas" element={<AssinaturaEletronica />} />
                <Route path="/integracoes/tribunais" element={<Tribunais />} />
                <Route path="/integracoes/google" element={<GoogleWorkspace />} />
                <Route path="/integracoes/contabilidade" element={<Contabilidade />} />
                <Route path="/configuracoes/api" element={<ApiConfig />} />
                <Route path="/seguranca" element={<Seguranca />} />
                <Route path="/configuracoes" element={<Configuracoes />} />

                {/* ADVBOX */}
                <Route path="/advbox/clientes" element={<AdvboxClientes />} />
                <Route path="/advbox/processos" element={<AdvboxProcessos />} />
                <Route path="/advbox/processos/:id" element={<AdvboxProcessoDetalhes />} />
                <Route path="/advbox/aniversariantes" element={<AdvboxAniversariantes />} />
                <Route path="/advbox/movimentacoes" element={<AdvboxMovimentacoes />} />
                <Route path="/advbox/transacoes" element={<AdvboxTransacoes />} />
                <Route path="/advbox/tarefas" element={<AdvboxTarefas />} />
              </Route>

              {/* Formulário público de captação (link/QR Code) */}
              <Route path="/f/:token" element={<FormularioPublico />} />

              {/* Avaliação pública de satisfação (link/QR Code, sem login) */}
              <Route path="/avaliacao/:token" element={<AvaliacaoPublica />} />
              <Route path="/satisfacao" element={<SatisfacaoPublica />} />

              {/* Portal do Cliente (externo, novo namespace) */}
              <Route path="/portal-cliente/login" element={<PortalLogin />} />
              <Route path="/portal-cliente/cadastro" element={<PortalCadastro />} />
              <Route path="/portal-cliente/redefinir-senha" element={<PortalRedefinirSenha />} />
              <Route path="/portal/redefinir-senha" element={<Navigate to="/portal-cliente/redefinir-senha" replace />} />
              <Route path="/portal" element={<Navigate to="/portal-cliente" replace />} />
              <Route path="/portal/login" element={<Navigate to="/portal-cliente/login" replace />} />
              <Route path="/portal/cadastro" element={<Navigate to="/portal-cliente/cadastro" replace />} />
              <Route path="/portal/documentos" element={<Navigate to="/portal-cliente/documentos" replace />} />
              <Route path="/portal/mensagens" element={<Navigate to="/portal-cliente/mensagens" replace />} />
              <Route path="/portal/perfil" element={<Navigate to="/portal-cliente/perfil" replace />} />
              <Route path="/portal/processo/:id" element={<PortalProcessoRedirect />} />
              <Route
                element={
                  <ClientProtectedRoute>
                    <PortalLayout />
                  </ClientProtectedRoute>
                }
              >
                <Route path="/portal-cliente" element={<PortalHome />} />
                <Route path="/portal-cliente/processos" element={<PortalProcessos />} />
                <Route path="/portal-cliente/processo/:id" element={<PortalProcessoDetalhes />} />
                <Route path="/portal-cliente/documentos" element={<PortalDocumentos />} />
                <Route path="/portal-cliente/mensagens" element={<PortalMensagens />} />
                <Route path="/portal-cliente/perfil" element={<PortalPerfil />} />
                <Route path="/portal-cliente/alterar-senha" element={<PortalAlterarSenha />} />
              </Route>


              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
