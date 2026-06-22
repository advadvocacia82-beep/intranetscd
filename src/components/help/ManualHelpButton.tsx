import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ManualHelpButtonProps {
  /** ID da seção dentro do Manual (ex: "fin-visao-cliente"). */
  section: string;
  /** Label do botão. Default: "Manual desta tela". */
  label?: string;
}

/**
 * Botão pequeno que leva ao Manual já scrollado na seção correta
 * via hash (#sectionId). O Manual.tsx escuta o hash e expande +
 * faz scrollIntoView automaticamente.
 */
export default function ManualHelpButton({ section, label = "Manual desta tela" }: ManualHelpButtonProps) {
  return (
    <Button asChild size="sm" variant="outline" className="gap-2">
      <Link to={`/manual#${section}`} title="Abrir o Manual nesta seção">
        <BookOpen className="h-4 w-4" />
        {label}
      </Link>
    </Button>
  );
}
