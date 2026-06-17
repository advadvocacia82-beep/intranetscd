import { forwardRef } from "react";
import { Input } from "@/components/ui/input";
import { maskBRLInput } from "@/lib/currency-brl";

interface Props {
  value: string;
  onChange: (masked: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

/**
 * Input de moeda BRL — formata enquanto o usuário digita.
 * Mantém o estado como string formatada (ex.: "2.500,00") e expõe via onChange.
 * Use parseBRL() para converter em number na hora de salvar.
 */
const CurrencyInputBRL = forwardRef<HTMLInputElement, Props>(function CurrencyInputBRL(
  { value, onChange, placeholder = "0,00", className, id, disabled, autoFocus },
  ref,
) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
        R$
      </span>
      <Input
        ref={ref}
        id={id}
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        className={`pl-10 text-right font-mono ${className ?? ""}`}
        value={value}
        onChange={(e) => onChange(maskBRLInput(e.target.value))}
        onFocus={(e) => e.currentTarget.select()}
      />
    </div>
  );
});

export default CurrencyInputBRL;
