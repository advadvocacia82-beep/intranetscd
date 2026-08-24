import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdvboxApoio } from "@/hooks/useAdvboxApoio";
import { useCriarFluxo } from "@/hooks/useAutomacaoFluxos";
import type { FluxoListItem } from "@/types/automacao";

const EM_BRANCO = "__em_branco__";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fluxosExistentes: FluxoListItem[];
}

export function NovoFluxoDialog({ open, onOpenChange, fluxosExistentes }: Props) {
  const navigate = useNavigate();
  const { apoio, isLoading, erro } = useAdvboxApoio();
  const criar = useCriarFluxo();

  const [nome, setNome] = useState("");
  const [vinculoTipo, setVinculoTipo] = useState<"grupo_acao" | "tipo_processo">("grupo_acao");
  const [grupo, setGrupo] = useState("");
  const [tipoProcesso, setTipoProcesso] = useState("");
  const [duplicarDe, setDuplicarDe] = useState(EM_BRANCO);

  const tipoSelecionado = apoio.tiposProcesso.find((t) => String(t.id) === tipoProcesso);
  const area = vinculoTipo === "grupo_acao" ? grupo : (tipoSelecionado?.group ?? null);
  const vinculoOk = vinculoTipo === "grupo_acao" ? !!grupo : !!tipoProcesso;

  const limpar = () => {
    setNome("");
    setGrupo("");
    setTipoProcesso("");
    setDuplicarDe(EM_BRANCO);
    setVinculoTipo("grupo_acao");
  };

  const salvar = async () => {
    const id = await criar.mutateAsync({
      nome: nome.trim(),
      area,
      vinculo: {
        kind: vinculoTipo,
        valor_texto: vinculoTipo === "grupo_acao" ? grupo : (tipoSelecionado?.type ?? null),
        valor_id: vinculoTipo === "tipo_processo" ? Number(tipoProcesso) : null,
      },
      duplicarDeFluxoId: duplicarDe === EM_BRANCO ? null : duplicarDe,
    });
    limpar();
    onOpenChange(false);
    navigate(`/automacao/fluxos/${id}`);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) limpar();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo fluxo</DialogTitle>
          <DialogDescription>
            Diga o nome do fluxo e para quais processos do ADVBOX ele vale. O desenho das etapas vem
            na próxima tela.
          </DialogDescription>
        </DialogHeader>

        {erro && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              As listas do ADVBOX não carregaram: {erro} Tente novamente em instantes.
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-4">
          <div className="space-y-1">
            <Label>Nome do fluxo</Label>
            <Input
              value={nome}
              placeholder="Ex.: BPC — Petição inicial"
              onChange={(e) => setNome(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Este fluxo vale para</Label>
            <RadioGroup
              value={vinculoTipo}
              onValueChange={(v) => setVinculoTipo(v as typeof vinculoTipo)}
              className="gap-2"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="grupo_acao" id="vinc-grupo" />
                <Label htmlFor="vinc-grupo" className="font-normal">
                  Uma área inteira (grupo de ação do ADVBOX)
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="tipo_processo" id="vinc-tipo" />
                <Label htmlFor="vinc-tipo" className="font-normal">
                  Um tipo de processo específico
                </Label>
              </div>
            </RadioGroup>
          </div>

          {vinculoTipo === "grupo_acao" ? (
            <div className="space-y-1">
              <Label>Grupo de ação</Label>
              <Select value={grupo} onValueChange={setGrupo} disabled={isLoading}>
                <SelectTrigger>
                  <SelectValue
                    placeholder={isLoading ? "Carregando do ADVBOX…" : "Escolha o grupo de ação"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {apoio.gruposAcao.map((g) => (
                    <SelectItem key={g.nome} value={g.nome}>
                      {g.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1">
              <Label>Tipo de processo</Label>
              <Select value={tipoProcesso} onValueChange={setTipoProcesso} disabled={isLoading}>
                <SelectTrigger>
                  <SelectValue
                    placeholder={isLoading ? "Carregando do ADVBOX…" : "Escolha o tipo de processo"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {apoio.tiposProcesso.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.type}
                      {t.group ? ` — ${t.group}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1">
            <Label>Começar</Label>
            <Select value={duplicarDe} onValueChange={setDuplicarDe}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={EM_BRANCO}>Do zero, em branco</SelectItem>
                {fluxosExistentes.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    Copiando: {f.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={salvar}
            disabled={!nome.trim() || !vinculoOk || criar.isPending}
            className="gap-1"
          >
            {criar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Criar e desenhar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
