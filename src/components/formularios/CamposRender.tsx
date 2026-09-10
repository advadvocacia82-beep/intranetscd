import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Camera, Paperclip, X } from "lucide-react";
import { useRef } from "react";
import { camposVisiveis, formatarTamanho, type CampoFormulario } from "@/lib/formularios/tipos";
import { maskCPF, maskPhone } from "@/lib/masks";

export interface ArquivoSelecionado {
  campo: string;
  file: File;
}

interface Props {
  campos: CampoFormulario[];
  respostas: Record<string, unknown>;
  onChange: (chave: string, valor: unknown) => void;
  erros?: Record<string, string>;
  arquivos?: ArquivoSelecionado[];
  onAddArquivos?: (campo: string, files: File[]) => void;
  onRemoveArquivo?: (index: number) => void;
  /** Modo somente leitura (pré-visualização interna). */
  somenteLeitura?: boolean;
}

export default function CamposRender({
  campos,
  respostas,
  onChange,
  erros = {},
  arquivos = [],
  onAddArquivos,
  onRemoveArquivo,
  somenteLeitura,
}: Props) {
  const visiveis = camposVisiveis(campos, respostas);

  return (
    <div className="space-y-5">
      {visiveis.map((campo) => (
        <div key={campo.chave} className="space-y-1.5">
          <Label htmlFor={campo.chave} className="text-sm font-medium">
            {campo.rotulo}
            {campo.obrigatorio && <span className="text-destructive"> *</span>}
          </Label>
          {campo.ajuda && <p className="text-xs text-muted-foreground">{campo.ajuda}</p>}

          <CampoInput
            campo={campo}
            valor={respostas[campo.chave]}
            onChange={(v) => onChange(campo.chave, v)}
            arquivos={arquivos}
            onAddArquivos={onAddArquivos}
            onRemoveArquivo={onRemoveArquivo}
            somenteLeitura={somenteLeitura}
          />

          {erros[campo.chave] && (
            <p className="text-xs text-destructive">{erros[campo.chave]}</p>
          )}
        </div>
      ))}
    </div>
  );
}

function CampoInput({
  campo,
  valor,
  onChange,
  arquivos = [],
  onAddArquivos,
  onRemoveArquivo,
  somenteLeitura,
}: {
  campo: CampoFormulario;
  valor: unknown;
  onChange: (v: unknown) => void;
  arquivos?: ArquivoSelecionado[];
  onAddArquivos?: (campo: string, files: File[]) => void;
  onRemoveArquivo?: (index: number) => void;
  somenteLeitura?: boolean;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const texto = valor == null ? "" : String(valor);

  switch (campo.tipo) {
    case "texto_longo":
      return (
        <Textarea
          id={campo.chave}
          rows={4}
          value={texto}
          disabled={somenteLeitura}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "cpf":
      return (
        <Input
          id={campo.chave}
          inputMode="numeric"
          value={texto}
          disabled={somenteLeitura}
          placeholder="000.000.000-00"
          onChange={(e) => onChange(maskCPF(e.target.value))}
        />
      );
    case "telefone":
      return (
        <Input
          id={campo.chave}
          inputMode="tel"
          value={texto}
          disabled={somenteLeitura}
          placeholder="(00) 00000-0000"
          onChange={(e) => onChange(maskPhone(e.target.value))}
        />
      );
    case "data":
      return (
        <Input
          id={campo.chave}
          type="date"
          value={texto}
          disabled={somenteLeitura}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "email":
      return (
        <Input
          id={campo.chave}
          type="email"
          value={texto}
          disabled={somenteLeitura}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "sim_nao":
      return (
        <div className="flex gap-2">
          {[
            { v: "sim", l: "Sim" },
            { v: "nao", l: "Não" },
          ].map((o) => (
            <Button
              key={o.v}
              type="button"
              variant={texto === o.v ? "default" : "outline"}
              size="sm"
              disabled={somenteLeitura}
              onClick={() => onChange(o.v)}
            >
              {o.l}
            </Button>
          ))}
        </div>
      );
    case "escolha_unica":
      return (
        <div className="flex flex-wrap gap-2">
          {campo.opcoes.map((op) => (
            <Button
              key={op}
              type="button"
              variant={texto === op ? "default" : "outline"}
              size="sm"
              disabled={somenteLeitura}
              onClick={() => onChange(op)}
            >
              {op}
            </Button>
          ))}
        </div>
      );
    case "escolha_multipla": {
      const lista = Array.isArray(valor) ? (valor as string[]) : [];
      return (
        <div className="space-y-2">
          {campo.opcoes.map((op) => (
            <label key={op} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={lista.includes(op)}
                disabled={somenteLeitura}
                onCheckedChange={(c) =>
                  onChange(c ? [...lista, op] : lista.filter((x) => x !== op))
                }
              />
              {op}
            </label>
          ))}
        </div>
      );
    }
    case "anexo": {
      const meus = arquivos
        .map((a, i) => ({ ...a, i }))
        .filter((a) => a.campo === campo.chave);
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={somenteLeitura}
              onClick={() => cameraRef.current?.click()}
            >
              <Camera size={15} className="mr-1.5" /> Fotografar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={somenteLeitura}
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip size={15} className="mr-1.5" /> Anexar arquivos
            </Button>
          </div>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              onAddArquivos?.(campo.chave, Array.from(e.target.files ?? []));
              e.currentTarget.value = "";
            }}
          />
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              onAddArquivos?.(campo.chave, Array.from(e.target.files ?? []));
              e.currentTarget.value = "";
            }}
          />
          {meus.length > 0 && (
            <ul className="space-y-1">
              {meus.map((a) => (
                <li
                  key={a.i}
                  className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs"
                >
                  <span className="truncate">{a.file.name}</span>
                  <span className="flex items-center gap-2 shrink-0 text-muted-foreground">
                    {formatarTamanho(a.file.size)}
                    <button type="button" onClick={() => onRemoveArquivo?.(a.i)} aria-label="Remover">
                      <X size={14} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }
    default:
      return (
        <Input
          id={campo.chave}
          value={texto}
          disabled={somenteLeitura}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}
