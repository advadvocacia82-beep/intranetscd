import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search, Inbox, Paperclip } from "lucide-react";
import { useRespostas } from "@/hooks/useFormularios";
import { STATUS_RESPOSTA, classeStatus, rotuloStatus } from "@/lib/formularios/tipos";
import { AREAS, rotuloArea } from "@/lib/formularios/modelos";
import RespostaDetalheDialog from "./RespostaDetalheDialog";

export default function AbaRespostas() {
  const [status, setStatus] = useState("__all__");
  const [area, setArea] = useState("__all__");
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);

  const { data, isLoading } = useRespostas({ status, area, busca });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Buscar por nome ou CPF"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[210px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todas as situações</SelectItem>
            {STATUS_RESPOSTA.map((s) => (
              <SelectItem key={s.valor} value={s.valor}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={area} onValueChange={setArea}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todas as áreas</SelectItem>
            {AREAS.map((a) => (
              <SelectItem key={a.valor} value={a.valor}>
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : !data?.length ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <Inbox size={30} className="text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Nenhuma resposta recebida com esses filtros.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {data.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setAberta(r.id)}
              className="flex w-full flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary/50"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.nome ?? "Sem nome"}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[
                    r.telefone || "Telefone não informado",
                    r.cidade || null,
                    rotuloArea(r.area),
                    (r as { form_formularios?: { nome?: string } }).form_formularios?.nome,
                    new Date(r.created_at).toLocaleString("pt-BR"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {!!r.arquivos && (
                <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                  <Paperclip size={13} /> {r.arquivos}
                </span>
              )}
              <Badge variant="outline" className={`shrink-0 ${classeStatus(r.status)}`}>
                {rotuloStatus(r.status)}
              </Badge>
            </button>
          ))}
        </div>
      )}

      <RespostaDetalheDialog
        respostaId={aberta}
        open={!!aberta}
        onOpenChange={(v) => !v && setAberta(null)}
      />
    </div>
  );
}
