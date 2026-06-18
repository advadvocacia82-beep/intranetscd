// Combobox genérico com busca em tempo real para os caches do ADVBOX.

import { useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

export type ComboItem = { value: string; label: string; sub?: string; raw?: any };

interface Props {
  value: string;
  onChange: (val: string, item?: ComboItem) => void;
  items: ComboItem[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  onSearchChange?: (s: string) => void;
  loading?: boolean;
  disabled?: boolean;
}

export default function ComboboxCache({
  value,
  onChange,
  items,
  placeholder = "Selecione...",
  searchPlaceholder = "Buscar...",
  emptyText = "Nada encontrado",
  onSearchChange,
  loading,
  disabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const selected = items.find((i) => i.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command shouldFilter={!onSearchChange}>
          <div className="flex items-center border-b px-2">
            <Search size={14} className="text-muted-foreground" />
            <CommandInput
              placeholder={searchPlaceholder}
              onValueChange={onSearchChange}
              className="border-0 focus:ring-0"
            />
          </div>
          <CommandList>
            {loading ? (
              <div className="p-2 text-sm text-muted-foreground">Carregando…</div>
            ) : (
              <>
                <CommandEmpty>{emptyText}</CommandEmpty>
                <CommandGroup>
                  {items.map((it) => (
                    <CommandItem
                      key={it.value}
                      value={`${it.label} ${it.sub ?? ""}`}
                      onSelect={() => {
                        onChange(it.value, it);
                        setOpen(false);
                      }}
                    >
                      <Check className={cn("mr-2 h-4 w-4", value === it.value ? "opacity-100" : "opacity-0")} />
                      <div className="flex flex-col">
                        <span>{it.label}</span>
                        {it.sub && <span className="text-xs text-muted-foreground">{it.sub}</span>}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
