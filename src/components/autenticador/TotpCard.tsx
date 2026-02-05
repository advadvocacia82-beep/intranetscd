import { useState, useEffect, useCallback } from "react";
import { Copy, Check, Trash2, Building2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { generateTotpCode, getRemainingSeconds } from "@/lib/totp";
import { cn } from "@/lib/utils";

interface TotpCardProps {
  id: string;
  name: string;
  issuer: string;
  secret: string;
  algorithm: string;
  digits: number;
  period: number;
  isAdmin: boolean;
  onDelete: (id: string) => void;
}

export default function TotpCard({
  id,
  name,
  issuer,
  secret,
  algorithm,
  digits,
  period,
  isAdmin,
  onDelete,
}: TotpCardProps) {
  const [code, setCode] = useState(() => generateTotpCode(secret, algorithm, digits, period));
  const [remaining, setRemaining] = useState(() => getRemainingSeconds(period));
  const [copied, setCopied] = useState(false);

  const refreshCode = useCallback(() => {
    setCode(generateTotpCode(secret, algorithm, digits, period));
    setRemaining(getRemainingSeconds(period));
  }, [secret, algorithm, digits, period]);

  useEffect(() => {
    refreshCode();
    const interval = setInterval(() => {
      const r = getRemainingSeconds(period);
      setRemaining(r);
      if (r === period) {
        setCode(generateTotpCode(secret, algorithm, digits, period));
      }
    }, 500);
    return () => clearInterval(interval);
  }, [refreshCode, period, secret, algorithm, digits]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const progress = (remaining / period) * 100;
  const isLow = remaining <= 5;

  const formatCode = (c: string) => {
    if (c.length === 6) return `${c.slice(0, 3)} ${c.slice(3)}`;
    if (c.length === 8) return `${c.slice(0, 4)} ${c.slice(4)}`;
    return c;
  };

  return (
    <Card className="group relative overflow-hidden transition-all hover:shadow-md">
      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10 text-primary shrink-0">
              <Building2 size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground truncate">{name}</h3>
              {issuer && (
                <p className="text-[11px] text-muted-foreground truncate">{issuer}</p>
              )}
            </div>
          </div>
          {isAdmin && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
              onClick={() => onDelete(id)}
            >
              <Trash2 size={14} />
            </Button>
          )}
        </div>

        {/* Code */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center gap-2 bg-muted/60 hover:bg-muted rounded-lg py-3 px-4 transition-colors cursor-pointer"
          >
            <span
              className={cn(
                "text-2xl font-mono font-bold tracking-[0.2em] tabular-nums",
                isLow ? "text-destructive" : "text-primary"
              )}
            >
              {formatCode(code)}
            </span>
            {copied ? (
              <Check size={16} className="text-primary shrink-0" />
            ) : (
              <Copy size={16} className="text-muted-foreground shrink-0" />
            )}
          </button>
        </div>

        {/* Timer bar */}
        <div className="mt-3 flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                isLow ? "bg-destructive" : "bg-primary"
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
          <span
            className={cn(
              "text-[11px] font-mono font-medium tabular-nums w-5 text-right",
              isLow ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {remaining}s
          </span>
        </div>
      </div>
    </Card>
  );
}
