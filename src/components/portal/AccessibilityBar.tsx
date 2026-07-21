import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Type, Contrast, Minus, Plus } from "lucide-react";

const KEY = "portal-a11y";

interface A11yState { scale: number; hc: boolean; }

function load(): A11yState {
  try { return JSON.parse(localStorage.getItem(KEY) || "") || { scale: 1, hc: false }; }
  catch { return { scale: 1, hc: false }; }
}

export default function AccessibilityBar() {
  const [state, setState] = useState<A11yState>(load);

  useEffect(() => {
    document.documentElement.style.fontSize = `${state.scale * 100}%`;
    document.documentElement.classList.toggle("portal-hc", state.hc);
    localStorage.setItem(KEY, JSON.stringify(state));
    return () => { document.documentElement.style.fontSize = ""; };
  }, [state]);

  const set = (patch: Partial<A11yState>) => setState((s) => ({ ...s, ...patch }));

  return (
    <div className="flex items-center gap-1 border-l pl-2 ml-1" role="group" aria-label="Acessibilidade">
      <Button variant="ghost" size="icon" title="Diminuir texto" aria-label="Diminuir texto"
        onClick={() => set({ scale: Math.max(0.85, state.scale - 0.1) })}>
        <Minus size={16} />
      </Button>
      <Type size={14} className="text-muted-foreground" aria-hidden />
      <Button variant="ghost" size="icon" title="Aumentar texto" aria-label="Aumentar texto"
        onClick={() => set({ scale: Math.min(1.5, state.scale + 0.1) })}>
        <Plus size={16} />
      </Button>
      <Button variant={state.hc ? "default" : "ghost"} size="icon" title="Alto contraste" aria-label="Alto contraste"
        onClick={() => set({ hc: !state.hc })}>
        <Contrast size={16} />
      </Button>
    </div>
  );
}
