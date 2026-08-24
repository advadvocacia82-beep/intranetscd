/**
 * Dados de apoio do ADVBox para montar fluxos: colaboradores, grupos de ação,
 * tipos de processo, fases e tipos de tarefa.
 *
 * Fonte: GET /settings. A Etapa 1 confirmou que GET /users NÃO existe — os
 * colaboradores vêm de settings.users[]. Setor também não existe na API.
 */

import { useQuery } from "@tanstack/react-query";
import { advboxProxyGet } from "@/lib/advboxProxy";
import type {
  AdvboxSettings,
  AdvboxSettingsLawsuitType,
  AdvboxSettingsStage,
  AdvboxSettingsTask,
  AdvboxSettingsUser,
} from "@/types/automacao";

export interface GrupoAcao {
  /** Não existe id próprio de grupo em /settings: o nome é a chave. */
  nome: string;
  /** Ids de tipo de processo que pertencem a este grupo. */
  tipos: number[];
}

export interface ApoioAdvbox {
  colaboradores: AdvboxSettingsUser[];
  tiposProcesso: AdvboxSettingsLawsuitType[];
  gruposAcao: GrupoAcao[];
  fases: AdvboxSettingsStage[];
  tiposTarefa: AdvboxSettingsTask[];
}

function organizar(settings: AdvboxSettings): ApoioAdvbox {
  const tiposProcesso = [...(settings.lawsuit_types ?? [])].sort((a, b) =>
    (a.type ?? "").localeCompare(b.type ?? "", "pt-BR"),
  );

  const porGrupo = new Map<string, number[]>();
  tiposProcesso.forEach((t) => {
    const g = (t.group ?? "").trim();
    if (!g) return;
    if (!porGrupo.has(g)) porGrupo.set(g, []);
    porGrupo.get(g)!.push(t.id);
  });

  return {
    colaboradores: [...(settings.users ?? [])].sort((a, b) =>
      (a.name ?? "").localeCompare(b.name ?? "", "pt-BR"),
    ),
    tiposProcesso,
    gruposAcao: [...porGrupo.entries()]
      .map(([nome, tipos]) => ({ nome, tipos }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    fases: [...(settings.stages ?? [])].sort((a, b) =>
      (a.stage ?? "").localeCompare(b.stage ?? "", "pt-BR"),
    ),
    tiposTarefa: [...(settings.tasks ?? [])].sort((a, b) =>
      (a.task ?? "").localeCompare(b.task ?? "", "pt-BR"),
    ),
  };
}

const VAZIO: ApoioAdvbox = {
  colaboradores: [],
  tiposProcesso: [],
  gruposAcao: [],
  fases: [],
  tiposTarefa: [],
};

export function useAdvboxApoio() {
  const query = useQuery({
    queryKey: ["advbox_apoio_settings"],
    queryFn: async () => organizar(await advboxProxyGet<AdvboxSettings>("settings")),
    staleTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  return {
    apoio: query.data ?? VAZIO,
    isLoading: query.isLoading,
    /** Quando o ADVBOX está fora do ar a tela continua funcionando, só sem as listas. */
    erro: query.error instanceof Error ? query.error.message : null,
    recarregar: query.refetch,
  };
}

export function nomeColaborador(apoio: ApoioAdvbox, id?: number | null): string | null {
  if (!id) return null;
  return apoio.colaboradores.find((c) => c.id === id)?.name ?? null;
}
