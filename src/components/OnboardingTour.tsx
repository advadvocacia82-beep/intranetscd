import { useEffect, useState } from "react";
import { Joyride, STATUS, EVENTS, type Step, type EventData } from "react-joyride";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

const STEPS: Step[] = [
  {
    target: "body",
    placement: "center",
    title: "Bem-vinda, Sueli! 👋",
    content:
      "Vou te mostrar onde fica cada coisa em 1 minuto. Pode pular se preferir explorar sozinha — é tranquilo.",
  },
  {
    target: '[data-tour="dashboard-cards"]',
    title: "Painel principal",
    content:
      "Aqui você vê de relance: processos ativos, clientes, prazos do dia, tarefas, publicações DJE e audiências.",
  },
  {
    target: '[data-tour="sidebar"]',
    title: "Menu lateral",
    content:
      "Por aqui você navega entre Jurídico, Financeiro, CRM, RH, Comunicação, IA e Arquivos. A barra de busca no topo encontra qualquer item rápido.",
    placement: "right",
  },
  {
    target: '[data-tour="manual-button"]',
    title: "Manual completo",
    content:
      "Esqueceu como faz alguma coisa? Clique aqui pra abrir o manual completo. Tem passo-a-passo de cada área.",
  },
  {
    target: '[data-tour="help-fab"]',
    title: 'Botão "Ajuda" (?)',
    content:
      "Em qualquer tela, esse botão abre um guia rápido daquela tela específica. Use sempre que tiver dúvida.",
    placement: "left",
  },
  {
    target: '[data-tour="profile-area"]',
    title: "Seu perfil",
    content:
      "Aqui você ajusta seu perfil e pode refazer este tour quando quiser. Pronto, você está pronta para usar a intranet! 🎉",
    placement: "right",
  },
];

export default function OnboardingTour() {
  const { user } = useAuth();
  const location = useLocation();
  const [run, setRun] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!user || checked) return;
    if (location.pathname !== "/") return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("onboarding_completed")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      setChecked(true);
      if (data && (data as any).onboarding_completed === false) {
        setTimeout(() => setRun(true), 800);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, location.pathname, checked]);

  const markCompleted = async () => {
    if (!user) return;
    await supabase
      .from("profiles")
      .update({ onboarding_completed: true } as any)
      .eq("user_id", user.id);
  };

  const handleEvent = (data: EventData) => {
    const { status, type } = data;
    if (
      status === STATUS.FINISHED ||
      status === STATUS.SKIPPED ||
      type === EVENTS.TOUR_END
    ) {
      setRun(false);
      void markCompleted();
    }
  };

  if (!run) return null;

  return (
    <Joyride
      steps={STEPS}
      run={run}
      continuous
      scrollToFirstStep
      onEvent={handleEvent}
      options={{ skipBeacon: true, showProgress: true }}
      locale={{
        back: "Voltar",
        close: "Fechar",
        last: "Concluir",
        next: "Próximo",
        skip: "Pular tour",
      }}
      styles={{
        options: {
          primaryColor: "hsl(var(--primary))",
          textColor: "hsl(var(--foreground))",
          backgroundColor: "hsl(var(--background))",
          arrowColor: "hsl(var(--background))",
          overlayColor: "rgba(0, 0, 0, 0.65)",
          zIndex: 10000,
        },
        tooltip: {
          borderRadius: 14,
          fontSize: 15,
          padding: 20,
        },
        tooltipTitle: {
          fontSize: 17,
          fontWeight: 700,
          marginBottom: 6,
        },
        buttonNext: {
          fontSize: 15,
          padding: "10px 18px",
          borderRadius: 10,
        },
        buttonBack: {
          fontSize: 15,
          padding: "10px 14px",
          marginRight: 10,
        },
        buttonSkip: {
          fontSize: 14,
          padding: "8px 12px",
        },
      }}
    />
  );
}
