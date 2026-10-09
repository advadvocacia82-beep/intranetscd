import { useEffect, useState } from "react";
import { format, isValid, parse } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface Props {
  id: string;
  valor: string;
  onChange: (valor: string) => void;
  disabled?: boolean;
  grande?: boolean;
}

function dataIso(valor: string) {
  const data = parse(valor, "yyyy-MM-dd", new Date());
  return isValid(data) && format(data, "yyyy-MM-dd") === valor ? data : undefined;
}

export default function DataFormularioInput({ id, valor, onChange, disabled, grande }: Props) {
  const selecionada = dataIso(valor);
  const [texto, setTexto] = useState(selecionada ? format(selecionada, "dd/MM/yyyy") : "");
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    const data = dataIso(valor);
    if (data) setTexto(format(data, "dd/MM/yyyy"));
  }, [valor]);

  const digitada = parse(texto, "dd/MM/yyyy", new Date());
  const valida = /^\d{2}\/\d{2}\/\d{4}$/.test(texto) && isValid(digitada) && format(digitada, "dd/MM/yyyy") === texto;

  return (
    <div className="space-y-2">
      <div className="flex min-w-0 gap-2">
        <Input
          id={id}
          type="text"
          inputMode="numeric"
          placeholder="dd/mm/aaaa"
          maxLength={10}
          className={grande ? "h-12 min-w-0 flex-1 text-base" : "min-w-0 flex-1"}
          value={texto}
          disabled={disabled}
          aria-invalid={erro}
          aria-describedby={erro ? `${id}-data-erro` : undefined}
          onBlur={() => setErro(Boolean(texto) && !valida)}
          onChange={(e) => {
            const numeros = e.target.value.replace(/\D/g, "").slice(0, 8);
            const proximo = numeros.replace(/^(\d{2})(\d)/, "$1/$2").replace(/^(\d{2}\/\d{2})(\d)/, "$1/$2");
            setTexto(proximo);
            setErro(false);
            const data = parse(proximo, "dd/MM/yyyy", new Date());
            const completa = proximo.length === 10 && isValid(data) && format(data, "dd/MM/yyyy") === proximo;
            onChange(completa ? format(data, "yyyy-MM-dd") : "");
          }}
        />
        <Popover open={aberto} onOpenChange={setAberto}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="icon" disabled={disabled}
              className={grande ? "h-12 w-12 shrink-0" : "shrink-0"}
              aria-label="Escolher data no calendário" title="Escolher data no calendário">
              <CalendarDays className="h-5 w-5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto max-w-[calc(100vw-2rem)] p-0">
            <Calendar mode="single" locale={ptBR} selected={selecionada} defaultMonth={selecionada}
              captionLayout="dropdown-buttons" fromYear={1900} toYear={new Date().getFullYear() + 10}
              classNames={{ caption_label: "hidden", caption_dropdowns: "flex gap-2 px-8", dropdown: "rounded-md border border-input bg-background text-foreground p-1 text-sm", dropdown_icon: "hidden" }}
              onSelect={(data) => {
                if (!data) return;
                setTexto(format(data, "dd/MM/yyyy"));
                setErro(false);
                onChange(format(data, "yyyy-MM-dd"));
                setAberto(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
      {erro && <p id={`${id}-data-erro`} className="text-sm text-destructive">Informe uma data válida no formato dd/mm/aaaa.</p>}
    </div>
  );
}