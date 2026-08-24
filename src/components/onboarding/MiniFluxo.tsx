import { ArrowRight, CircleDot } from "lucide-react";
import { Link } from "react-router-dom";

interface Props {
  anteriorLabel?: string | null;
  anteriorSlug?: string | null;
  atual: string;
  proximaLabel?: string | null;
  proximaSlug?: string | null;
}

export default function MiniFluxo({ anteriorLabel, anteriorSlug, atual, proximaLabel, proximaSlug }: Props) {
  if (!anteriorLabel && !proximaLabel) return null;

  const Item = ({ label, slug, ativo }: { label: string; slug?: string | null; ativo?: boolean }) => {
    const inner = (
      <span
        className={`px-3 py-1.5 rounded-lg text-xs border ${
          ativo ? "bg-primary/10 border-primary/40 text-primary font-semibold" : "bg-muted/50 border-border text-muted-foreground"
        }`}
      >
        {label}
      </span>
    );
    return slug && !ativo ? <Link to={`/onboarding/aula/${slug}`}>{inner}</Link> : inner;
  };

  return (
    <div className="flex items-center gap-2 flex-wrap p-3 rounded-xl border border-border bg-card">
      <CircleDot size={14} className="text-muted-foreground" />
      {anteriorLabel && (
        <>
          <Item label={anteriorLabel} slug={anteriorSlug} />
          <ArrowRight size={14} className="text-muted-foreground" />
        </>
      )}
      <Item label={atual} ativo />
      {proximaLabel && (
        <>
          <ArrowRight size={14} className="text-muted-foreground" />
          <Item label={proximaLabel} slug={proximaSlug} />
        </>
      )}
    </div>
  );
}
