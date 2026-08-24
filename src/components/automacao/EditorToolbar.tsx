import { Copy, FlaskConical, History, Loader2, Save, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { GrupoAcao } from "@/hooks/useAdvboxApoio";
import type { FlowStatus, FlowTriggerRow } from "@/types/automacao";

const ROTULO_STATUS: Record<FlowStatus, string> = {
  rascunho: "Rascunho",
  ativo: "Ativo",
  pausado: "Pausado",
  arquivado: "Arquivado",
};

interface Props {
  nome: string;
  onNome: (nome: string) => void;
  area: string | null;
  status: FlowStatus;
  versao: number;
  triggers: FlowTriggerRow[];
  gruposAcao: GrupoAcao[];
  onVincular: (grupo: string) => void;
  alteracoesNaoSalvas: boolean;
  salvando: boolean;
  publicando: boolean;
  onSalvar: () => void;
  onTestar: () => void;
  /** Testar com um processo real do ADVBOX, sem criar nada lá. */
  onTestarProcesso: () => void;
  /** Histórico de versões publicadas. */
  onVersoes: () => void;
  onPublicar: () => void;
  onDuplicar: () => void;
}

export function EditorToolbar({
  nome,
  onNome,
  area,
  status,
  versao,
  triggers,
  gruposAcao,
  onVincular,
  alteracoesNaoSalvas,
  salvando,
  publicando,
  onSalvar,
  onTestar,
  onTestarProcesso,
  onVersoes,
  onPublicar,
  onDuplicar,
}: Props) {
  const vinculo = triggers[0];
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
      <Input
        value={nome}
        onChange={(e) => onNome(e.target.value)}
        aria-label="Nome do fluxo"
        className="h-9 w-full max-w-[260px] border-transparent bg-transparent text-base font-semibold hover:border-input focus-visible:border-input"
      />

      <Badge variant="outline" className="shrink-0">
        {area ?? "Sem área"}
      </Badge>

      <Select
        value={vinculo?.valor_texto ?? ""}
        onValueChange={onVincular}
      >
        <SelectTrigger className="h-9 w-[220px]">
          <SelectValue placeholder="Vincular a um grupo do ADVBOX" />
        </SelectTrigger>
        <SelectContent>
          {gruposAcao.map((g) => (
            <SelectItem key={g.nome} value={g.nome}>
              {g.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Badge variant={status === "ativo" ? "default" : "secondary"} className="shrink-0">
        {ROTULO_STATUS[status]} · v{versao}
      </Badge>

      {alteracoesNaoSalvas ? (
        <span className="text-xs text-warning">Alterações não salvas</span>
      ) : (
        <span className="text-xs text-muted-foreground">Tudo salvo</span>
      )}

      <div className="ml-auto flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="gap-1" onClick={onTestar}>
          <FlaskConical className="h-4 w-4" />
          Testar
        </Button>
        <Button size="sm" variant="outline" className="gap-1" onClick={onTestarProcesso}>
          <FlaskConical className="h-4 w-4" />
          Testar com processo real
        </Button>
        <Button size="sm" variant="outline" className="gap-1" onClick={onVersoes}>
          <History className="h-4 w-4" />
          Versões
        </Button>
        <Button size="sm" variant="outline" className="gap-1" onClick={onDuplicar}>
          <Copy className="h-4 w-4" />
          Duplicar
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="gap-1"
          onClick={onSalvar}
          disabled={salvando}
        >
          {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar
        </Button>
        <Button size="sm" className="gap-1" onClick={onPublicar} disabled={publicando}>
          {publicando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          Publicar
        </Button>
      </div>
    </div>
  );
}
