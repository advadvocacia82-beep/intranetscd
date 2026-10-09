import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Camera, Image as ImageIcon, Paperclip, X } from "lucide-react";
import { useRef } from "react";
import {
  camposVisiveis,
  ehCampoArquivo,
  formatarTamanho,
  type CampoFormulario,
} from "@/lib/formularios/tipos";
import { maskCPF, maskPhone } from "@/lib/masks";
import DataFormularioInput from "./DataFormularioInput";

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
  /** Botões e textos maiores, pensado no celular. */
  grande?: boolean;
  /** Quando informado, mostra apenas estes campos (uma etapa). */
  apenas?: CampoFormulario[];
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
  grande,
  apenas,
}: Props) {
  const visiveis = apenas ?? camposVisiveis(campos, respostas);

  return (
    <div className={grande ? "space-y-7" : "space-y-5"}>
      {visiveis.map((campo) => (
        <div key={campo.chave} className="space-y-2">
          <Label
            htmlFor={campo.chave}
            className={grande ? "text-base font-medium leading-snug" : "text-sm font-medium"}
          >
            {campo.rotulo}
            {campo.obrigatorio && <span className="text-destructive"> *</span>}
          </Label>
          {campo.ajuda && (
            <p className={grande ? "text-sm text-muted-foreground" : "text-xs text-muted-foreground"}>
              {campo.ajuda}
            </p>
          )}

          <CampoInput
            campo={campo}
            valor={respostas[campo.chave]}
            onChange={(v) => onChange(campo.chave, v)}
            arquivos={arquivos}
            onAddArquivos={onAddArquivos}
            onRemoveArquivo={onRemoveArquivo}
            somenteLeitura={somenteLeitura}
            grande={grande}
          />

          {erros[campo.chave] && (
            <p className="text-sm font-medium text-destructive">{erros[campo.chave]}</p>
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
  grande,
}: {
  campo: CampoFormulario;
  valor: unknown;
  onChange: (v: unknown) => void;
  arquivos?: ArquivoSelecionado[];
  onAddArquivos?: (campo: string, files: File[]) => void;
  onRemoveArquivo?: (index: number) => void;
  somenteLeitura?: boolean;
  grande?: boolean;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galeriaRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const texto = valor == null ? "" : String(valor);
  const alturaInput = grande ? "h-12 text-base" : "";
  const tamanhoBotao = grande ? "default" : "sm";

  if (ehCampoArquivo(campo.tipo)) {
    const meus = arquivos.map((a, i) => ({ ...a, i })).filter((a) => a.campo === campo.chave);
    const aceitaFoto = campo.tipo !== "arquivo";
    const aceitaArquivo = campo.tipo !== "foto";
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {aceitaFoto && (
            <>
              <Button
                type="button"
                variant="outline"
                size={tamanhoBotao}
                disabled={somenteLeitura}
                onClick={() => cameraRef.current?.click()}
              >
                <Camera size={16} className="mr-1.5" /> Fotografar
              </Button>
              <Button
                type="button"
                variant="outline"
                size={tamanhoBotao}
                disabled={somenteLeitura}
                onClick={() => galeriaRef.current?.click()}
              >
                <ImageIcon size={16} className="mr-1.5" /> Escolher da galeria
              </Button>
            </>
          )}
          {aceitaArquivo && (
            <Button
              type="button"
              variant="outline"
              size={tamanhoBotao}
              disabled={somenteLeitura}
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip size={16} className="mr-1.5" /> Anexar arquivo
            </Button>
          )}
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
          ref={galeriaRef}
          type="file"
          accept="image/*"
          multiple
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
          <ul className="space-y-2">
            {meus.map((a) => (
              <li
                key={a.i}
                className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-2"
              >
                {a.file.type.startsWith("image/") && (
                  <img
                    src={URL.createObjectURL(a.file)}
                    alt={`Pré-visualização de ${a.file.name}`}
                    className="h-12 w-12 shrink-0 rounded-lg object-cover"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{a.file.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatarTamanho(a.file.size)}
                  </span>
                </span>
                <button
                  type="button"
                  className="shrink-0 rounded-lg p-2 text-muted-foreground hover:text-destructive"
                  onClick={() => onRemoveArquivo?.(a.i)}
                  aria-label={`Apagar ${a.file.name}`}
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  switch (campo.tipo) {
    case "texto_longo":
      return (
        <Textarea
          id={campo.chave}
          rows={grande ? 5 : 4}
          className={grande ? "text-base" : ""}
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
          className={alturaInput}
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
          className={alturaInput}
          value={texto}
          disabled={somenteLeitura}
          placeholder="(00) 00000-0000"
          onChange={(e) => onChange(maskPhone(e.target.value))}
        />
      );
    case "data":
      return (
        <DataFormularioInput
          id={campo.chave}
          valor={texto}
          grande={grande}
          disabled={somenteLeitura}
          onChange={onChange}
        />
      );
    case "email":
      return (
        <Input
          id={campo.chave}
          type="email"
          inputMode="email"
          className={alturaInput}
          value={texto}
          disabled={somenteLeitura}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "valor":
      return (
        <Input
          id={campo.chave}
          inputMode="decimal"
          className={alturaInput}
          value={texto}
          disabled={somenteLeitura}
          placeholder="R$ 0,00"
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "sim_nao":
    case "sim_nao_naosei": {
      const opcoes =
        campo.tipo === "sim_nao" ? ["Sim", "Não"] : ["Sim", "Não", "Não sei"];
      return (
        <div className="flex flex-wrap gap-2">
          {opcoes.map((o) => (
            <Button
              key={o}
              type="button"
              variant={texto === o ? "default" : "outline"}
              size={tamanhoBotao}
              className={grande ? "min-w-[96px] h-12" : ""}
              disabled={somenteLeitura}
              onClick={() => onChange(o)}
            >
              {o}
            </Button>
          ))}
        </div>
      );
    }
    case "escolha_unica":
      return (
        <div className={grande ? "grid gap-2" : "flex flex-wrap gap-2"}>
          {campo.opcoes.map((op) => (
            <Button
              key={op}
              type="button"
              variant={texto === op ? "default" : "outline"}
              size={tamanhoBotao}
              className={grande ? "h-auto justify-start whitespace-normal py-3 text-left text-base" : ""}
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
            <label
              key={op}
              className={`flex items-center gap-3 rounded-xl border border-border p-3 ${
                grande ? "text-base" : "text-sm"
              }`}
            >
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
    default:
      return (
        <Input
          id={campo.chave}
          className={alturaInput}
          value={texto}
          disabled={somenteLeitura}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}
