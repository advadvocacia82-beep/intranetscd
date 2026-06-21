import { forwardRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { maskBRLInput, parseBRL, formatBRL } from "@/lib/currency-brl";

interface Props {
  value: string;
  onChange: (masked: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Mostra a dica inline abaixo do campo. Default: true. */
  showHint?: boolean;
  /** Texto da dica. Default: orientação padrão. */
  hint?: string;
}

/**
 * Máscara INTELIGENTE de moeda BRL.
 *
 * Comportamento:
 * 1) Usuário digita SÓ números (sem , ou .) → estilo "calculadora" tradicional
 *    (2500 = R$ 25,00). Mantém compatibilidade.
 * 2) Usuário digita com vírgula ou ponto → o texto digitado é preservado enquanto
 *    edita; ao perder o foco, é normalizado interpretando vírgula como decimal
 *    BR e ponto como milhar (ou ponto como decimal EN se não houver vírgula).
 *
 * Exemplos após blur:
 *   "2500,00"   → "2.500,00"
 *   "2500,5"    → "2.500,50"
 *   "2.500,00"  → "2.500,00"
 *   "2500.00"   → "2.500,00"
 *   "250000"    → "2.500,00"  (modo centavos)
 */
function smartMask(raw: string): string {
  if (!raw) return "";
  if (/[.,]/.test(raw)) {
    // Mantém o que o usuário digitou (só limpa caracteres não numéricos/separadores)
    return raw.replace(/[^\d.,-]/g, "");
  }
  // Sem separador → modo centavos (compat)
  return maskBRLInput(raw);
}

const DEFAULT_HINT =
  "Dica: digite 2500,00 para R$ 2.500,00 — ou 250000 (sem vírgula, em centavos).";

const CurrencyInputBRL = forwardRef<HTMLInputElement, Props>(function CurrencyInputBRL(
  {
    value,
    onChange,
    placeholder = "0,00",
    className,
    id,
    disabled,
    autoFocus,
    showHint = true,
    hint = DEFAULT_HINT,
  },
  ref,
) {
  const [focused, setFocused] = useState(false);

  function handleBlur() {
    setFocused(false);
    if (!value) return;
    const n = parseBRL(value);
    if (n > 0) {
      // formatBRL é determinístico (regex manual) — garante separador de milhar
      // mesmo em browsers/ambientes onde Intl pt-BR pode falhar.
      onChange(formatBRL(n));
    } else {
      onChange("");
    }
  }

  return (
    <div className="space-y-1">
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
          onChange={(e) => onChange(smartMask(e.target.value))}
          onFocus={(e) => {
            setFocused(true);
            e.currentTarget.select();
          }}
          onBlur={handleBlur}
        />
      </div>
      {showHint && (
        <p className="text-[11px] leading-tight text-muted-foreground">{hint}</p>
      )}
    </div>
  );
});

export default CurrencyInputBRL;
