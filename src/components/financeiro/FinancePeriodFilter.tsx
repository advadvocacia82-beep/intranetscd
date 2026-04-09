import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon } from "lucide-react";
import { format, startOfMonth, endOfMonth, subMonths, subDays } from "date-fns";
import { cn } from "@/lib/utils";

export type PeriodType = "mes_atual" | "3_meses" | "6_meses" | "personalizado";

export interface PeriodRange {
  start: Date;
  end: Date;
}

const LABELS: Record<PeriodType, string> = {
  mes_atual: "Mês Atual",
  "3_meses": "3 Meses",
  "6_meses": "6 Meses",
  personalizado: "Personalizado",
};

interface Props {
  period: PeriodType;
  onPeriodChange: (p: PeriodType) => void;
  customRange: { from?: Date; to?: Date };
  onCustomRangeChange: (r: { from?: Date; to?: Date }) => void;
}

export function getPeriodRange(period: PeriodType, customRange: { from?: Date; to?: Date }): PeriodRange {
  const today = new Date();
  switch (period) {
    case "mes_atual":
      return { start: startOfMonth(today), end: endOfMonth(today) };
    case "3_meses":
      return { start: subMonths(startOfMonth(today), 2), end: endOfMonth(today) };
    case "6_meses":
      return { start: subMonths(startOfMonth(today), 5), end: endOfMonth(today) };
    case "personalizado":
      return { start: customRange.from || startOfMonth(today), end: customRange.to || today };
    default:
      return { start: startOfMonth(today), end: endOfMonth(today) };
  }
}

export default function FinancePeriodFilter({ period, onPeriodChange, customRange, onCustomRangeChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-6">
      {(Object.keys(LABELS) as PeriodType[]).map((p) => (
        <Button key={p} size="sm" variant={period === p ? "default" : "outline"} onClick={() => onPeriodChange(p)}>
          {LABELS[p]}
        </Button>
      ))}
      {period === "personalizado" && (
        <div className="flex gap-2 items-center">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className={cn("justify-start text-left font-normal", !customRange.from && "text-muted-foreground")}>
                <CalendarIcon className="mr-1 h-3 w-3" />
                {customRange.from ? format(customRange.from, "dd/MM/yy") : "De"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar mode="single" selected={customRange.from} onSelect={(d) => onCustomRangeChange({ ...customRange, from: d })} className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
          <span className="text-muted-foreground text-xs">até</span>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className={cn("justify-start text-left font-normal", !customRange.to && "text-muted-foreground")}>
                <CalendarIcon className="mr-1 h-3 w-3" />
                {customRange.to ? format(customRange.to, "dd/MM/yy") : "Até"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar mode="single" selected={customRange.to} onSelect={(d) => onCustomRangeChange({ ...customRange, to: d })} className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
        </div>
      )}
    </div>
  );
}
