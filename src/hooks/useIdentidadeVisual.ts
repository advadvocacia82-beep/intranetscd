import { useQuery } from "@tanstack/react-query";
import { fetchIdentidadeAtiva, type IdentidadeVisual } from "@/lib/papelTimbrado";

export function useIdentidadeVisual() {
  const query = useQuery<IdentidadeVisual | null>({
    queryKey: ["escritorio-identidade-visual"],
    queryFn: fetchIdentidadeAtiva,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return { identidade: query.data ?? null, ...query };
}
