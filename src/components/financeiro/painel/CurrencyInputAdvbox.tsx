// Input de moeda BRL específico do Painel ADVBOX.
// Diferença em relação ao CurrencyInputBRL global:
//   - Dígitos puros são interpretados como REAIS inteiros (1621 → 1.621,00),
//     não como centavos. Mantém vírgula/ponto preservados durante a digitação.
//   - No blur normaliza para "1.621,00" com 2 casas decimais.

import { forwardRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { parseBRL } from "@/lib/currency-brl";

interface Props {
  value: string;
  onChange: (masked: string) => void;
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

function maskWhileTyping(raw: string): string {
  if (!raw) return "";
  // Mantém apenas dígitos, vírgula, ponto.
  const cleaned = raw.replace(/[^\d.,-]/g, "");
  if (!cleaned) return "";
  if (/[.,]/.test(cleaned)) {
    // Usuário usou separador → preserva enquanto edita.
    return cleaned;
  }
  // Apenas dígitos → formata como REAIS inteiros com separador de milhar.
  const n = parseInt(cleaned, 10);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("pt-BR");
}

const CurrencyInputAdvbox = forwardRef<HTMLInputElement, Props>(function CurrencyInputAdvbox(
  { value, onChange, placeholder = "0,00", id, disabled, autoFocus, className },
  ref,
) {
  const [, setFocused] = useState(false);

  function handleBlur() {
    setFocused(false);
    if (!value) return;
    const n = parseBRL(value);
    if (n > 0) {
      onChange(
        n.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
      );
    } else {
      onChange("");
    }
  }

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
        R$
      </span>
      <Input
        ref={ref}
        id={id}
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        className={`pl-10 text-right font-mono ${className ?? ""}`}
        value={value}
        onChange={(e) => onChange(maskWhileTyping(e.target.value))}
        onFocus={(e) => { setFocused(true); e.currentTarget.select(); }}
        onBlur={handleBlur}
      />
    </div>
  );
});

export default CurrencyInputAdvbox;
