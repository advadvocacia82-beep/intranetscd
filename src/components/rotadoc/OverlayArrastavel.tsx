import { useRef } from "react";

interface Props {
  /** posição relativa 0..1 (topo-esquerda do elemento, ou centro quando ancoraCentro) */
  x: number;
  y: number;
  /** tamanho relativo 0..1 (largura); altura é automática quando omitida */
  largura?: number;
  altura?: number;
  ancoraCentro?: boolean;
  onMover: (p: { x: number; y: number }) => void;
  onRedimensionar?: (largura: number) => void;
  children: React.ReactNode;
  rotulo?: string;
}

/**
 * Caixa arrastável (e opcionalmente redimensionável) sobreposta ao preview.
 * As coordenadas são relativas à página, então a posição vista aqui é
 * exatamente a posição gravada no PDF final.
 */
export function OverlayArrastavel({
  x, y, largura, altura, ancoraCentro, onMover, onRedimensionar, children, rotulo,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  const iniciarArraste = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const pai = ref.current?.parentElement;
    if (!pai) return;
    const r = pai.getBoundingClientRect();
    const mover = (ev: PointerEvent) => {
      const nx = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
      const ny = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
      onMover({ x: nx, y: ny });
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };

  const iniciarResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onRedimensionar) return;
    const pai = ref.current?.parentElement;
    if (!pai) return;
    const r = pai.getBoundingClientRect();
    const mover = (ev: PointerEvent) => {
      const esquerda = (ancoraCentro ? x - (largura ?? 0.2) / 2 : x) * r.width + r.left;
      onRedimensionar(Math.min(1, Math.max(0.04, (ev.clientX - esquerda) / r.width)));
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };

  return (
    <div
      ref={ref}
      onPointerDown={iniciarArraste}
      className="absolute flex select-none cursor-move items-center justify-center rounded ring-2 ring-primary/70 ring-offset-1 ring-offset-transparent"
      style={{
        left: `${x * 100}%`,
        top: `${y * 100}%`,
        width: largura !== undefined ? `${largura * 100}%` : undefined,
        height: altura !== undefined ? `${altura * 100}%` : undefined,
        transform: ancoraCentro ? "translate(-50%, -50%)" : undefined,
      }}
    >
      {children}
      {rotulo && (
        <span className="absolute -top-5 left-0 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground whitespace-nowrap">
          {rotulo}
        </span>
      )}
      {onRedimensionar && (
        <span
          onPointerDown={iniciarResize}
          className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-background bg-primary"
        />
      )}
    </div>
  );
}
