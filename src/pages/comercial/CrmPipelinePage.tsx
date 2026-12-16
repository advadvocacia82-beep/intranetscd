import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Kanban, TrendingUp, Users, MessageCircle, RefreshCw, MoreVertical, Pencil, StickyNote, Trash2, BarChart3, LayoutGrid, LineChart as LineChartIcon, Sparkles, Bot, Check, X, CalendarClock, Columns3, History } from "lucide-react";
import { useCrmStages, CrmStage } from "@/hooks/useCrmStages";
import CrmStagesManagerDialog from "@/components/crm/CrmStagesManagerDialog";
import LeadStageHistoryDialog from "@/components/crm/LeadStageHistoryDialog";
import CrmAnalyticsDashboard from "@/components/crm/CrmAnalyticsDashboard";
import CrmReportConfigDialog from "@/components/crm/CrmReportConfigDialog";
import { FollowupsPainel, useFollowups } from "@/components/crm/FollowupsPainel";
import { AgendarFollowupDialog } from "@/components/crm/AgendarFollowupDialog";
import { PotenciaisLeadsPainel } from "@/components/crm/PotenciaisLeadsPainel";
import { RemarketingPainel } from "@/components/crm/RemarketingPainel";
import { agruparFollowups } from "@/lib/crm/followups";
import { PERIODOS_LEADS, isPeriodoLeads, leadNoPeriodo, type PeriodoLeads } from "@/lib/crm/periodoLeads";
import { useSearchParams } from "react-router-dom";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

/**
 * Etapas do funil são DINÂMICAS: vêm da tabela `crm_pipeline_stages`.
 * Nada de lista fixa aqui — o usuário cria/edita/reordena/exclui pelo painel.
 */
type Stage = {
  id: string;
  label: string;
  emoji: string;
  /** cor base (hex) definida pelo usuário */
  color: string;
};

function toStage(s: CrmStage): Stage {
  return { id: s.slug, label: s.name, emoji: s.emoji || "•", color: s.color || "#3b82f6" };
}

/** hex + alpha → rgba (para faixas/badges/cards sem hardcodar Tailwind) */
function tint(hex: string, alpha: number) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full || "3b82f6", 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Abre o histórico de movimentações do lead (injetado pela página). */
const LeadHistoryContext = createContext<((l: Lead) => void) | null>(null);
/** Abre o agendamento de follow-up do lead (sem precisar passar por todas as colunas). */
const LeadFollowupContext = createContext<((l: Lead) => void) | null>(null);

type AiSuggestion = {
  to_stage: string;
  confidence: number;
  reason: string;
  suggested_at?: string;
};

type Lead = {
  id: string;
  nome: string | null;
  telefone: string | null;
  email: string | null;
  etapa: string | null;
  origem: string | null;
  profile_picture_url: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  updated_at: string | null;
  created_at?: string | null;
  observacoes?: string | null;
  ai_suggestion?: AiSuggestion | null;
  ai_moved_at?: string | null;
  ai_last_reason?: string | null;
  manual_override_at?: string | null;
};

/** Preenchido a partir de `crm_pipeline_stages` (slug → nome). */
const STAGE_LABEL: Record<string, string> = {};

function initials(name?: string | null) {
  if (!name) return "?";
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

function LeadCard({
  lead,
  stage,
  onEdit,
  onNote,
  onDelete,
  onAcceptAi,
  onDismissAi,
}: {
  lead: Lead;
  stage: Stage;
  onEdit?: (l: Lead) => void;
  onNote?: (l: Lead) => void;
  onDelete?: (l: Lead) => void;
  onAcceptAi?: (l: Lead) => void;
  onDismissAi?: (l: Lead) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id });
  const openHistory = useContext(LeadHistoryContext);
  const openFollowup = useContext(LeadFollowupContext);
  return (
    <div
      ref={setNodeRef}
      style={{ opacity: isDragging ? 0.4 : 1 }}
      className="relative group"
    >
      {/* Action menu (sits above drag handle, doesn't trigger drag) */}
      {(onEdit || onNote || onDelete || openHistory || openFollowup) && (
        <div
          className="absolute top-1.5 right-1.5 z-10"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 opacity-70 hover:opacity-100 hover:bg-background/70"
              >
                <MoreVertical size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {onEdit && (
                <DropdownMenuItem onSelect={() => onEdit(lead)}>
                  <Pencil size={14} className="mr-2" /> Editar
                </DropdownMenuItem>
              )}
              {onNote && (
                <DropdownMenuItem onSelect={() => onNote(lead)}>
                  <StickyNote size={14} className="mr-2" /> Observação
                </DropdownMenuItem>
              )}
              {openHistory && (
                <DropdownMenuItem onSelect={() => openHistory(lead)}>
                  <History size={14} className="mr-2" /> Histórico
                </DropdownMenuItem>
              )}
              {openFollowup && (
                <DropdownMenuItem onSelect={() => openFollowup(lead)}>
                  <CalendarClock size={14} className="mr-2" /> Agendar follow-up
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem
                  onSelect={() => onDelete(lead)}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 size={14} className="mr-2" /> Excluir
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <div {...listeners} {...attributes} className="cursor-grab active:cursor-grabbing">
        <Card
          className="p-3 pr-8 rounded-xl border border-border/60 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
          style={{ backgroundColor: tint(stage.color, 0.07) }}
        >
          <div className="flex items-start gap-2.5">
            <Avatar className="h-9 w-9 shrink-0">
              <AvatarImage src={lead.profile_picture_url ?? undefined} />
              <AvatarFallback className="text-[11px]">{initials(lead.nome)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate leading-tight">
                {lead.nome || "Lead sem nome"}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {lead.telefone || lead.email || "—"}
              </p>
              {lead.last_message_preview && (
                <p className="text-[11px] text-muted-foreground/90 mt-1 line-clamp-2">
                  {lead.last_message_preview}
                </p>
              )}
              {lead.observacoes && (
                <p className="text-[11px] text-foreground/80 mt-1 line-clamp-2 italic bg-background/50 rounded px-1.5 py-0.5 border border-border/40">
                  📝 {lead.observacoes}
                </p>
              )}
              {/* IA: movimento automático recente */}
              {lead.ai_moved_at && !lead.ai_suggestion && (
                <div
                  className="mt-1.5 flex items-center gap-1 text-[10px] text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 border border-purple-200/60 dark:border-purple-800/40 rounded px-1.5 py-0.5"
                  title={lead.ai_last_reason || "Movido pela IA"}
                >
                  <Bot size={11} />
                  <span className="font-semibold">IA moveu</span>
                  <span className="truncate text-purple-600/80 dark:text-purple-400/80">
                    · {lead.ai_last_reason}
                  </span>
                </div>
              )}
              {/* IA: sugestão de mudança */}
              {lead.ai_suggestion && (
                <div
                  className="mt-1.5 rounded border border-amber-200/70 dark:border-amber-700/40 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-1"
                  title={lead.ai_suggestion.reason}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1 text-[10px] text-amber-800 dark:text-amber-200 font-semibold">
                    <Sparkles size={11} />
                    Sugestão IA · {Math.round((lead.ai_suggestion.confidence ?? 0) * 100)}%
                  </div>
                  <p className="text-[10px] text-amber-900/90 dark:text-amber-100/90 line-clamp-2 mt-0.5">
                    Mover para <b>{STAGE_LABEL[lead.ai_suggestion.to_stage] || lead.ai_suggestion.to_stage}</b> — {lead.ai_suggestion.reason}
                  </p>
                  {(onAcceptAi || onDismissAi) && (
                    <div className="flex items-center gap-1 mt-1">
                      {onAcceptAi && (
                        <Button
                          size="sm"
                          variant="default"
                          className="h-6 px-2 text-[10px] gap-1"
                          onClick={() => onAcceptAi(lead)}
                        >
                          <Check size={11} /> Aceitar
                        </Button>
                      )}
                      {onDismissAi && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[10px] gap-1"
                          onClick={() => onDismissAi(lead)}
                        >
                          <X size={11} /> Ignorar
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="flex items-center gap-1.5 mt-1.5">
                {lead.origem && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4">
                    {lead.origem}
                  </Badge>
                )}
                {lead.last_message_at && (
                  <span className="text-[10px] text-muted-foreground">
                    {formatDistanceToNow(new Date(lead.last_message_at), { addSuffix: true, locale: ptBR })}
                  </span>
                )}
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function StageColumn({
  stage,
  leads,
  isOver,
  onEdit,
  onNote,
  onDelete,
  onAcceptAi,
  onDismissAi,
  columnRef,
  index,
  total,
}: {
  stage: Stage;
  leads: Lead[];
  isOver: boolean;
  onEdit: (l: Lead) => void;
  onNote: (l: Lead) => void;
  onDelete: (l: Lead) => void;
  onAcceptAi: (l: Lead) => void;
  onDismissAi: (l: Lead) => void;
  columnRef?: (el: HTMLDivElement | null) => void;
  index?: number;
  total?: number;
}) {
  const { setNodeRef } = useDroppable({ id: stage.id });
  const positionLabel = index !== undefined && total !== undefined ? ` (coluna ${index + 1} de ${total})` : "";
  return (
    <div
      ref={columnRef}
      tabIndex={0}
      role="group"
      aria-label={`Etapa ${stage.label}${positionLabel} — ${leads.length} ${leads.length === 1 ? "lead" : "leads"}`}
      className="min-w-[280px] w-[280px] flex flex-col outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background rounded-xl"
    >
      <div className="h-1.5 rounded-t-xl" style={{ backgroundColor: stage.color }} aria-hidden="true" />
      <div className="px-3 py-2 bg-card border-x border-b border-border/60 rounded-b-xl flex items-center gap-2">
        <span className="text-base leading-none" aria-hidden="true">{stage.emoji}</span>
        <span className="text-xs font-semibold uppercase tracking-wide text-foreground truncate">
          {stage.label}
        </span>
        <Badge
          className="ml-auto text-[10px] border-0 text-foreground"
          style={{ backgroundColor: tint(stage.color, 0.22) }}
          aria-label={`${leads.length} leads`}
        >
          {leads.length}
        </Badge>
      </div>
      <div
        ref={setNodeRef}
        className={`mt-2 space-y-2 min-h-[200px] flex-1 p-1 rounded-lg transition-colors ${
          isOver ? "bg-primary/5 ring-2 ring-primary/40 ring-dashed" : ""
        }`}
      >
        {leads.map((l) => (
          <LeadCard key={l.id} lead={l} stage={stage} onEdit={onEdit} onNote={onNote} onDelete={onDelete} onAcceptAi={onAcceptAi} onDismissAi={onDismissAi} />
        ))}
        {leads.length === 0 && (
          <div className="border border-dashed border-border/60 rounded-lg p-6 text-center">
            <p className="text-xs text-muted-foreground">Arraste leads para cá</p>
          </div>
        )}
      </div>
    </div>
  );
}


function PipelineScroller({
  stages,
  byStage,
  overId,
  openEdit,
  openNote,
  setDeleteLead,
  acceptAiSuggestion,
  dismissAiSuggestion,
}: {
  stages: Stage[];
  byStage: Record<string, Lead[]>;
  overId: string | null;
  openEdit: (l: Lead) => void;
  openNote: (l: Lead) => void;
  setDeleteLead: (l: Lead) => void;
  acceptAiSuggestion: (l: Lead) => void;
  dismissAiSuggestion: (l: Lead) => void;
}) {
  const topRef = useRef<HTMLDivElement>(null);
  const kanbanRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef<"top" | "kanban" | null>(null);
  const columnRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [contentWidth, setContentWidth] = useState(0);
  const [needsScroll, setNeedsScroll] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);

  const focusColumn = useCallback((i: number) => {
    const clamped = Math.max(0, Math.min(stages.length - 1, i));
    const el = columnRefs.current[clamped];
    if (!el) return;
    el.focus({ preventScroll: false });
    el.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
    setFocusedIndex(clamped);
  }, [stages.length]);

  const onKanbanKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Only handle when focus is on a column (not on inner cards/buttons)
    const target = e.target as HTMLElement;
    const isColumn = target.getAttribute("role") === "group" && target.getAttribute("aria-label")?.startsWith("Etapa");
    const current = focusedIndex ?? 0;
    if (e.key === "ArrowRight") {
      if (!isColumn && focusedIndex === null) { focusColumn(0); e.preventDefault(); return; }
      focusColumn(current + 1); e.preventDefault();
    } else if (e.key === "ArrowLeft") {
      if (!isColumn && focusedIndex === null) { focusColumn(0); e.preventDefault(); return; }
      focusColumn(current - 1); e.preventDefault();
    } else if (e.key === "Home") {
      focusColumn(0); e.preventDefault();
    } else if (e.key === "End") {
      focusColumn(stages.length - 1); e.preventDefault();
    } else if (e.key === "PageDown") {
      focusColumn(current + 3); e.preventDefault();
    } else if (e.key === "PageUp") {
      focusColumn(current - 3); e.preventDefault();
    }
  };

  // Track which column has focus (via focusin bubbling)
  useEffect(() => {
    const container = kanbanRef.current;
    if (!container) return;
    const handler = (e: FocusEvent) => {
      const idx = columnRefs.current.findIndex((el) => el === e.target);
      if (idx >= 0) setFocusedIndex(idx);
    };
    container.addEventListener("focusin", handler);
    return () => container.removeEventListener("focusin", handler);
  }, []);


  const recompute = useCallback(() => {
    const k = kanbanRef.current;
    if (!k) return;
    setContentWidth(k.scrollWidth);
    setNeedsScroll(k.scrollWidth > k.clientWidth + 4);
    const max = k.scrollWidth - k.clientWidth;
    setProgress(max > 0 ? k.scrollLeft / max : 0);
  }, []);

  useEffect(() => {
    recompute();
    const k = kanbanRef.current;
    if (!k) return;
    const ro = new ResizeObserver(recompute);
    ro.observe(k);
    Array.from(k.children).forEach((c) => ro.observe(c as Element));
    window.addEventListener("resize", recompute);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", recompute);
    };
  }, [recompute, byStage]);

  const onTopScroll = () => {
    if (syncingRef.current === "kanban") { syncingRef.current = null; return; }
    const t = topRef.current, k = kanbanRef.current;
    if (!t || !k) return;
    syncingRef.current = "top";
    k.scrollLeft = t.scrollLeft;
    const max = k.scrollWidth - k.clientWidth;
    setProgress(max > 0 ? k.scrollLeft / max : 0);
  };
  const onKanbanScroll = () => {
    if (syncingRef.current === "top") { syncingRef.current = null; return; }
    const t = topRef.current, k = kanbanRef.current;
    if (!t || !k) return;
    syncingRef.current = "kanban";
    t.scrollLeft = k.scrollLeft;
    const max = k.scrollWidth - k.clientWidth;
    setProgress(max > 0 ? k.scrollLeft / max : 0);
  };

  // Shift + wheel → horizontal scroll (native wheel usually already does this,
  // but we also translate vertical wheel to horizontal when Shift is held).
  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const k = kanbanRef.current;
    if (!k) return;
    if (e.shiftKey && e.deltaY !== 0) {
      k.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  };

  // Drag-to-scroll on empty areas of the kanban container
  const dragState = useRef<{ startX: number; startLeft: number; active: boolean }>({ startX: 0, startLeft: 0, active: false });
  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Only start drag on the container background, not on cards/buttons
    if (target.closest("[data-lead-card], button, a, input, textarea, [role='menu']")) return;
    const k = kanbanRef.current;
    if (!k) return;
    dragState.current = { startX: e.clientX, startLeft: k.scrollLeft, active: true };
    k.style.cursor = "grabbing";
  };
  const endDrag = () => {
    dragState.current.active = false;
    if (kanbanRef.current) kanbanRef.current.style.cursor = "";
  };
  const onMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState.current.active) return;
    const k = kanbanRef.current;
    if (!k) return;
    k.scrollLeft = dragState.current.startLeft - (e.clientX - dragState.current.startX);
  };

  return (
    <div className="relative">
      {/* Sticky top horizontal scrollbar */}
      {needsScroll && (
        <div className="sticky top-0 z-20 -mx-1 px-1 pb-2 pt-1 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70 border-b border-border/40 rounded-md">
          <div
            ref={topRef}
            onScroll={onTopScroll}
            className="overflow-x-auto overflow-y-hidden pipeline-thin-scroll"
            style={{ height: 14 }}
            aria-label="Rolagem horizontal do pipeline"
          >
            <div style={{ width: contentWidth, height: 1 }} />
          </div>
          {/* Progress indicator (position of viewport across content) */}
          <div className="mt-1 h-0.5 w-full bg-border/40 rounded-full relative overflow-hidden">
            <div
              className="absolute top-0 h-full bg-primary/60 rounded-full transition-all duration-150"
              style={{
                width: `${kanbanRef.current ? Math.max(8, (kanbanRef.current.clientWidth / Math.max(kanbanRef.current.scrollWidth, 1)) * 100) : 20}%`,
                left: `${progress * (100 - (kanbanRef.current ? (kanbanRef.current.clientWidth / Math.max(kanbanRef.current.scrollWidth, 1)) * 100 : 20))}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Screen-reader instructions */}
      <p className="sr-only" id="pipeline-kbd-help">
        Use as setas esquerda e direita para navegar entre as colunas do pipeline.
        Home vai para a primeira coluna, End para a última. Page Up e Page Down rolam por várias colunas.
      </p>
      {/* Live region announcing the focused column */}
      <div className="sr-only" aria-live="polite" role="status">
        {focusedIndex !== null ? `${stages[focusedIndex]?.label}, coluna ${focusedIndex + 1} de ${stages.length}, ${(byStage[stages[focusedIndex]?.id] ?? []).length} leads` : ""}
      </div>

      <div
        ref={kanbanRef}
        onScroll={onKanbanScroll}
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onKeyDown={onKanbanKeyDown}
        role="list"
        aria-label="Colunas do pipeline"
        aria-describedby="pipeline-kbd-help"
        className="flex gap-3 overflow-x-auto pb-6 snap-x pipeline-thin-scroll select-none"
      >
        {stages.map((stage, i) => (
          <div key={stage.id} role="listitem" className="snap-start" data-lead-card>
            <StageColumn
              stage={stage}
              leads={byStage[stage.id] ?? []}
              isOver={overId === stage.id}
              onEdit={openEdit}
              onNote={openNote}
              onDelete={setDeleteLead}
              onAcceptAi={acceptAiSuggestion}
              onDismissAi={dismissAiSuggestion}
              columnRef={(el) => { columnRefs.current[i] = el; }}
              index={i}
              total={stages.length}
            />
          </div>
        ))}
      </div>

      <style>{`
        .pipeline-thin-scroll::-webkit-scrollbar { height: 8px; width: 8px; }
        .pipeline-thin-scroll::-webkit-scrollbar-track { background: transparent; }
        .pipeline-thin-scroll::-webkit-scrollbar-thumb { background: hsl(var(--muted-foreground) / 0.35); border-radius: 9999px; }
        .pipeline-thin-scroll::-webkit-scrollbar-thumb:hover { background: hsl(var(--muted-foreground) / 0.55); }
        .pipeline-thin-scroll { scrollbar-width: thin; scrollbar-color: hsl(var(--muted-foreground) / 0.35) transparent; }
      `}</style>
    </div>
  );
}

export default function CrmPipelinePage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const periodoParam = searchParams.get("periodo");
  const periodo: PeriodoLeads = isPeriodoLeads(periodoParam) ? periodoParam : "dia";
  const setPeriodo = (v: PeriodoLeads) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (v === "dia") next.delete("periodo");
      else next.set("periodo", v);
      return next;
    }, { replace: true });
  const [tab, setTab] = useState<string>(
    ["followups", "potenciais", "remarketing"].includes(searchParams.get("aba") || "") ? (searchParams.get("aba") as string) : "funil",
  );
  const [followupLead, setFollowupLead] = useState<Lead | null>(null);
  const { data: followups = [] } = useFollowups();
  const followupsVencidos = useMemo(() => agruparFollowups(followups).atrasados.length, [followups]);
  const [reportConfigOpen, setReportConfigOpen] = useState(false);
  const [stagesManagerOpen, setStagesManagerOpen] = useState(false);
  const [historyLead, setHistoryLead] = useState<Lead | null>(null);

  // Etapas dinâmicas (fonte da verdade: crm_pipeline_stages)
  const { stages: dbStages } = useCrmStages();
  const stages = useMemo(() => dbStages.map(toStage), [dbStages]);
  const stageLabels = useMemo(
    () => Object.fromEntries(stages.map((s) => [s.id, s.label])) as Record<string, string>,
    [stages],
  );
  useEffect(() => {
    for (const k of Object.keys(STAGE_LABEL)) delete STAGE_LABEL[k];
    Object.assign(STAGE_LABEL, stageLabels);
  }, [stageLabels]);
  const firstStageId = stages[0]?.id ?? "novo_lead";

  // Action dialogs state
  const [editLead, setEditLead] = useState<Lead | null>(null);
  const [editForm, setEditForm] = useState({ nome: "", telefone: "", email: "", origem: "" });
  const [noteLead, setNoteLead] = useState<Lead | null>(null);
  const [noteText, setNoteText] = useState("");
  const [deleteLead, setDeleteLead] = useState<Lead | null>(null);
  const [saving, setSaving] = useState(false);

  function openEdit(l: Lead) {
    setEditLead(l);
    setEditForm({
      nome: l.nome ?? "",
      telefone: l.telefone ?? "",
      email: l.email ?? "",
      origem: l.origem ?? "",
    });
  }
  function openNote(l: Lead) {
    setNoteLead(l);
    setNoteText(l.observacoes ?? "");
  }

  async function saveEdit() {
    if (!editLead) return;
    setSaving(true);
    const { data, error } = await supabase
      .from("crm_leads")
      .update({
        nome: editForm.nome.trim() || editLead.nome,
        telefone: editForm.telefone.trim() || null,
        email: editForm.email.trim() || null,
        origem: editForm.origem.trim() || "manual",
        updated_at: new Date().toISOString(),
      })
      .eq("id", editLead.id)
      .select("id");
    setSaving(false);
    if (error) return toast.error("Falha ao salvar: " + error.message);
    if (!data || data.length === 0) {
      await load();
      return toast.error("O banco não confirmou a alteração (sem permissão). Nada foi salvo.");
    }
    toast.success("Lead atualizado");
    setEditLead(null);
    load();
  }

  async function saveNote() {
    if (!noteLead) return;
    setSaving(true);
    const { data, error } = await supabase
      .from("crm_leads")
      .update({ observacoes: noteText, updated_at: new Date().toISOString() })
      .eq("id", noteLead.id)
      .select("id");
    setSaving(false);
    if (error) return toast.error("Falha ao salvar observação: " + error.message);
    if (!data || data.length === 0) {
      await load();
      return toast.error("O banco não confirmou a observação. Nada foi salvo.");
    }
    toast.success("Observação salva");
    setNoteLead(null);
    load();
  }

  async function confirmDelete() {
    if (!deleteLead) return;
    const id = deleteLead.id;
    setSaving(true);
    lastManualWriteRef.current = Date.now();
    const { data, error } = await supabase.from("crm_leads").delete().eq("id", id).select("id");
    setSaving(false);
    if (error) {
      console.error("[CRM] DELETE lead falhou", { id, error });
      return toast.error("Falha ao excluir: " + error.message);
    }
    if (!data || data.length === 0) {
      console.error("[CRM] DELETE lead retornou 0 linhas (RLS?)", { id });
      await load();
      return toast.error("O banco não confirmou a exclusão (sem permissão). O lead continua ativo.");
    }
    // Confirma que a linha realmente não existe mais antes de dizer que excluiu
    const { data: check } = await supabase.from("crm_leads").select("id").eq("id", id).maybeSingle();
    if (check) {
      await load();
      return toast.error("O lead ainda existe no banco. Exclusão não concluída.");
    }
    removedIdsRef.current.add(id);
    setLeads((arr) => arr.filter((l) => l.id !== id));
    toast.success("Lead excluído");
    setDeleteLead(null);
    load();
  }

  async function acceptAiSuggestion(l: Lead) {
    if (!l.ai_suggestion) return;
    // Sugestões antigas podem apontar para etapas do funil anterior (desativadas): traduz para o funil novo.
    const ETAPA_NOVA: Record<string, string> = {
      primeiro_contato: "em_qualificacao", encaminhado_humano: "em_qualificacao", em_atendimento: "em_qualificacao",
      agendamento_marcado: "em_qualificacao", proposta_enviada: "contrato_enviado", cliente_fechado: "contrato_assinado",
      perdido: "reativacao",
    };
    const toStage = ETAPA_NOVA[l.ai_suggestion.to_stage] ?? l.ai_suggestion.to_stage;
    const reason = l.ai_suggestion.reason;
    setLeads((arr) => arr.map((x) => (x.id === l.id ? { ...x, etapa: toStage, ai_suggestion: null, ai_moved_at: new Date().toISOString(), ai_last_reason: reason } : x)));
    const { data: updated, error } = await supabase
      .from("crm_leads")
      // aceite da sugestão é ação humana → conta como movimentação manual
      .update({ etapa: toStage, ai_suggestion: null, ai_moved_at: new Date().toISOString(), ai_last_reason: reason, stage_change_source: "manual", manual_stage_override: true, manual_override_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", l.id)
      .select("id, etapa");
    if (error || !updated || updated.length === 0 || updated[0].etapa !== toStage) {
      toast.error(error ? "Falha ao aplicar sugestão: " + error.message : "O banco não confirmou a alteração.");
      load();
      return;
    }
    await supabase.from("crm_pipeline_events").insert({
      lead_id: l.id,
      tipo: "stage_updated_ai_accepted",
      from_stage: l.etapa,
      to_stage: toStage,
      is_manual: true,
      payload: { reason, confidence: l.ai_suggestion.confidence },
    });
    toast.success(`Movido para ${STAGE_LABEL[toStage] || toStage}`);
  }

  async function dismissAiSuggestion(l: Lead) {
    setLeads((arr) => arr.map((x) => (x.id === l.id ? { ...x, ai_suggestion: null } : x)));
    await supabase.from("crm_leads").update({ ai_suggestion: null, updated_at: new Date().toISOString() }).eq("id", l.id);
    await supabase.from("crm_pipeline_events").insert({
      lead_id: l.id,
      tipo: "ai_suggestion_dismissed",
      from_stage: l.etapa,
      to_stage: l.ai_suggestion?.to_stage ?? null,
      is_manual: true,
      payload: { reason: l.ai_suggestion?.reason },
    });
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  /** ids excluídos localmente: nunca podem reaparecer por sync/realtime */
  const removedIdsRef = useRef<Set<string>>(new Set());
  /** timestamp da última escrita manual — evita que realtime sobrescreva a ação recente */
  const lastManualWriteRef = useRef(0);

  async function load() {
    setLoading(true);
    // Lê todas as páginas (a API devolve no máximo 1.000 linhas por vez)
    const PAGE = 1000;
    let data: Lead[] = [];
    let error: unknown = null;
    for (let from = 0; ; ) {
      const res = await supabase
        .from("crm_leads")
        .select("id, nome, telefone, email, etapa, origem, profile_picture_url, last_message_at, last_message_preview, updated_at, created_at, observacoes, ai_suggestion, ai_moved_at, ai_last_reason, manual_override_at")
        .order("updated_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (res.error) { error = res.error; break; }
      const rows = (res.data ?? []) as Lead[];
      data = data.concat(rows);
      if (rows.length === 0) break;
      from += rows.length;
    }
    if (error) {
      toast.error("Erro ao carregar leads");
      console.error(error);
    } else {
      const rows = (data ?? []) as Lead[];
      setLeads(rows.filter((l) => !removedIdsRef.current.has(l.id)));
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    const channel = supabase
      .channel("crm-pipeline")
      .on("postgres_changes", { event: "*", schema: "public", table: "crm_leads" }, () => {
        // Não recarrega em cima de uma alteração manual acabada de aplicar
        if (Date.now() - lastManualWriteRef.current < 2500) return;
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // Filtro por data de entrada do lead (Fortaleza); padrão: Hoje
  const filteredLeads = useMemo(() => {
    const agora = new Date();
    return leads.filter((l) => leadNoPeriodo(l.created_at, periodo, agora));
  }, [leads, periodo]);

  const byStage = useMemo(() => {
    const map: Record<string, Lead[]> = Object.fromEntries(stages.map((s) => [s.id, [] as Lead[]]));
    for (const l of filteredLeads) {
      const key = l.etapa && map[l.etapa] ? l.etapa : firstStageId;
      if (!map[key]) map[key] = [];
      map[key].push(l);
    }
    return map;
  }, [filteredLeads, stages, firstStageId]);

  const activeLead = useMemo(() => leads.find((l) => l.id === activeId) || null, [activeId, leads]);
  const activeStage = useMemo(
    () => stages.find((s) => s.id === activeLead?.etapa) || stages[0],
    [activeLead, stages],
  );

  const total = filteredLeads.length;
  const ativos = filteredLeads.filter((l) => l.etapa && !["cliente_fechado", "perdido"].includes(l.etapa)).length;
  const fechados = filteredLeads.filter((l) => l.etapa === "cliente_fechado").length;

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  function onDragOver(e: { over: { id: string | number } | null }) {
    setOverId(e.over ? String(e.over.id) : null);
  }

  async function onDragEnd(e: DragEndEvent) {
    const leadId = String(e.active.id);
    const newStage = e.over ? String(e.over.id) : null;
    setActiveId(null);
    setOverId(null);
    if (!newStage || !stages.find((s) => s.id === newStage)) return;

    const current = leads.find((l) => l.id === leadId);
    if (!current || current.etapa === newStage) return;

    const prev = current.etapa;

    // Optimistic update
    lastManualWriteRef.current = Date.now();
    setLeads((arr) =>
      arr.map((l) => (l.id === leadId ? { ...l, etapa: newStage, updated_at: new Date().toISOString() } : l)),
    );

    const { data: auth } = await supabase.auth.getUser();

    // Movimentação manual tem prioridade absoluta: trava o lead contra IA/automação.
    const { data: updated, error } = await supabase
      .from("crm_leads")
      .update({
        etapa: newStage,
        stage_change_source: "manual",
        manual_stage_override: true,
        stage_updated_by: auth?.user?.id ?? null,
        manual_override_at: new Date().toISOString(),
        ai_suggestion: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", leadId)
      .select("id, etapa");

    const rollback = (msg: string) => {
      toast.error(msg);
      setLeads((arr) => arr.map((l) => (l.id === leadId ? { ...l, etapa: prev ?? null } : l)));
    };

    if (error) {
      console.error("[CRM] UPDATE etapa falhou", { leadId, newStage, error });
      return rollback("Falha ao mover lead: " + error.message);
    }
    if (!updated || updated.length === 0) {
      console.error("[CRM] UPDATE etapa retornou 0 linhas (RLS?)", { leadId, newStage });
      rollback("O banco não confirmou a movimentação (sem permissão). Lead não foi movido.");
      await load();
      return;
    }
    if (updated[0].etapa !== newStage) {
      console.error("[CRM] etapa gravada difere da solicitada", { leadId, newStage, gravada: updated[0].etapa });
      rollback("A etapa não foi salva no banco. Lead permanece na etapa anterior.");
      await load();
      return;
    }

    // Releitura independente: garante persistência real (não só o retorno do UPDATE)
    const { data: verify } = await supabase
      .from("crm_leads")
      .select("etapa")
      .eq("id", leadId)
      .maybeSingle();
    if (verify && verify.etapa !== newStage) {
      console.error("[CRM] persistência falhou na releitura", { leadId, newStage, lida: verify.etapa });
      rollback("A etapa não persistiu no banco. Lead permanece na etapa anterior.");
      await load();
      return;
    }

    await supabase.from("crm_pipeline_events").insert({
      lead_id: leadId,
      tipo: "stage_updated_manual",
      from_stage: prev ?? null,
      to_stage: newStage,
      is_manual: true,
      payload: { source: "kanban_drag" },
    });

    toast.success(`Movido para ${stageLabels[newStage] || newStage}`);
  }

  return (
    <div className="max-w-[1600px] space-y-6">
      {/* Header premium */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between gap-4 flex-wrap"
      >
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary border border-primary/10 shadow-sm">
            <Kanban size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold tracking-tight text-foreground">
              CRM &amp; Pipeline Comercial
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {tab === "funil"
                ? "Arraste e solte os leads entre as etapas do funil"
                : tab === "followups"
                ? "Follow-ups do dia: envie com 1 clique"
                : tab === "potenciais"
                ? "Quem chegou e mandou muitas mensagens: prioridade e remarketing"
                : tab === "remarketing"
                ? "Campanhas para chamar de volta quem parou de responder"
                : "Visão analítica do funil de vendas"}
            </p>
          </div>
        </div>

        {/* Toolbar — view switcher + actions */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-border/60 bg-card p-1 shadow-sm">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTab("funil")}
              className={`h-8 px-3 rounded-lg transition-all ${
                tab === "funil"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LayoutGrid size={14} className="mr-1.5" />
              Funil
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTab("dashboard")}
              className={`h-8 px-3 rounded-lg transition-all ${
                tab === "dashboard"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BarChart3 size={14} className="mr-1.5" />
              Dashboard
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTab("followups")}
              className={`h-8 px-3 rounded-lg transition-all ${
                tab === "followups"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <CalendarClock size={14} className="mr-1.5" />
              Follow-ups
              {followupsVencidos > 0 && (
                <span className="ml-1.5 rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-destructive-foreground">{followupsVencidos}</span>
              )}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTab("potenciais")}
              className={`h-8 px-3 rounded-lg transition-all ${
                tab === "potenciais"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <TrendingUp size={14} className="mr-1.5" />
              Potenciais
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTab("remarketing")}
              className={`h-8 px-3 rounded-lg transition-all ${
                tab === "remarketing"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Sparkles size={14} className="mr-1.5" />
              Remarketing
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="rounded-xl">
            <RefreshCw size={14} className={`mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setTab("dashboard")}
            className="rounded-xl"
          >
            <LineChartIcon size={14} className="mr-1.5" />
            Analytics
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setStagesManagerOpen(true)}
            className="rounded-xl"
          >
            <Columns3 size={14} className="mr-1.5" />
            Gerenciar Etapas
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReportConfigOpen(true)}
            className="rounded-xl"
          >
            <CalendarClock size={14} className="mr-1.5" />
            Configurar Relatórios
          </Button>
          <CrmReportConfigDialog open={reportConfigOpen} onOpenChange={setReportConfigOpen} />
          <CrmStagesManagerDialog open={stagesManagerOpen} onOpenChange={setStagesManagerOpen} />
          <LeadStageHistoryDialog
            leadId={historyLead?.id ?? null}
            leadName={historyLead?.nome ?? null}
            stageLabels={stageLabels}
            onClose={() => setHistoryLead(null)}
          />
        </div>
      </motion.div>

      {/* Filtro de período (data de entrada do lead) */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Leads de:</span>
        <div className="inline-flex flex-wrap items-center rounded-xl border border-border/60 bg-card p-1 shadow-sm">
          {PERIODOS_LEADS.map(([v, label]) => (
            <Button
              key={v}
              variant="ghost"
              size="sm"
              aria-pressed={periodo === v}
              onClick={() => setPeriodo(v)}
              className={`h-8 px-3 rounded-lg ${periodo === v ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* Conteúdo */}
      <AnimatePresence mode="wait">
        {tab === "remarketing" ? (
          <motion.div key="remarketing" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <RemarketingPainel stageLabels={stageLabels} />
          </motion.div>
        ) : tab === "potenciais" ? (
          <motion.div key="potenciais" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <PotenciaisLeadsPainel stageLabels={stageLabels} onAgendarFollowup={(l) => setFollowupLead(l as any)} />
          </motion.div>
        ) : tab === "followups" ? (
          <motion.div key="followups" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <FollowupsPainel stageLabels={stageLabels} />
          </motion.div>
        ) : tab === "dashboard" ? (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            <CrmAnalyticsDashboard leads={filteredLeads} loading={loading} />
          </motion.div>
        ) : (
          <motion.div
            key="funil"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="space-y-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <Card className="p-4 flex items-center gap-3 rounded-2xl border border-border/60 hover:shadow-md transition-shadow">
                <div className="p-2.5 rounded-xl bg-primary/10"><Users size={20} className="text-primary" /></div>
                <div><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Total de Leads</p><p className="text-xl font-bold tabular-nums">{total}</p></div>
              </Card>
              <Card className="p-4 flex items-center gap-3 rounded-2xl border border-border/60 hover:shadow-md transition-shadow">
                <div className="p-2.5 rounded-xl bg-blue-500/10"><MessageCircle size={20} className="text-blue-600" /></div>
                <div><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Ativos no Funil</p><p className="text-xl font-bold tabular-nums">{ativos}</p></div>
              </Card>
              <Card className="p-4 flex items-center gap-3 rounded-2xl border border-border/60 hover:shadow-md transition-shadow">
                <div className="p-2.5 rounded-xl bg-emerald-500/10"><TrendingUp size={20} className="text-emerald-600" /></div>
                <div><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Clientes Fechados</p><p className="text-xl font-bold tabular-nums">{fechados}</p></div>
              </Card>
            </motion.div>

            <LeadHistoryContext.Provider value={setHistoryLead}>
            <LeadFollowupContext.Provider value={setFollowupLead}>
              <DndContext sensors={sensors} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd}>
                {stages.length === 0 ? (
                  <Card className="p-10 text-center rounded-2xl border-dashed">
                    <p className="text-sm text-muted-foreground">
                      Nenhuma etapa configurada. Use <b>Gerenciar Etapas</b> para criar as colunas do funil.
                    </p>
                  </Card>
                ) : (
                  <PipelineScroller stages={stages} byStage={byStage} overId={overId} openEdit={openEdit} openNote={openNote} setDeleteLead={setDeleteLead} acceptAiSuggestion={acceptAiSuggestion} dismissAiSuggestion={dismissAiSuggestion} />
                )}
                <DragOverlay>
                  {activeLead && activeStage ? <LeadCard lead={activeLead} stage={activeStage} /> : null}
                </DragOverlay>
              </DndContext>
            </LeadFollowupContext.Provider>
            </LeadHistoryContext.Provider>
          </motion.div>
        )}
      </AnimatePresence>



      {/* Editar Lead */}
      {followupLead && <AgendarFollowupDialog lead={followupLead} onClose={() => setFollowupLead(null)} />}
      <Dialog open={!!editLead} onOpenChange={(o) => !o && setEditLead(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Lead</DialogTitle>
            <DialogDescription>Atualize os dados do lead.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="ed-nome">Nome</Label>
              <Input id="ed-nome" value={editForm.nome} onChange={(e) => setEditForm((f) => ({ ...f, nome: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ed-tel">Telefone</Label>
              <Input id="ed-tel" value={editForm.telefone} onChange={(e) => setEditForm((f) => ({ ...f, telefone: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ed-email">E-mail</Label>
              <Input id="ed-email" type="email" value={editForm.email} onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ed-origem">Origem</Label>
              <Input id="ed-origem" value={editForm.origem} onChange={(e) => setEditForm((f) => ({ ...f, origem: e.target.value }))} placeholder="manual, meta_ads, indicacao..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditLead(null)}>Cancelar</Button>
            <Button onClick={saveEdit} disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Observação */}
      <Dialog open={!!noteLead} onOpenChange={(o) => !o && setNoteLead(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Observação do Lead</DialogTitle>
            <DialogDescription>
              {noteLead?.nome ? `Anotações sobre ${noteLead.nome}` : "Anotações internas sobre este lead."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Digite uma observação..."
            rows={6}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoteLead(null)}>Cancelar</Button>
            <Button onClick={saveNote} disabled={saving}>{saving ? "Salvando..." : "Salvar observação"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Excluir */}
      <AlertDialog open={!!deleteLead} onOpenChange={(o) => !o && setDeleteLead(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lead?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteLead?.nome ? `O lead "${deleteLead.nome}" ` : "Este lead "}
              será removido permanentemente do funil. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={saving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {saving ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
