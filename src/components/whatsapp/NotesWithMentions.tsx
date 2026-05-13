import React, { useEffect, useMemo, useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export interface MentionProfile {
  user_id: string;
  full_name: string;
}

interface NotesWithMentionsProps {
  value: string;
  onChange: (value: string, mentionedUserIds: string[]) => void;
  profiles: MentionProfile[];
  placeholder?: string;
  rows?: number;
  className?: string;
  disabled?: boolean;
}

/**
 * Extrai user_ids mencionados em um texto comparando "@Nome" com profiles.full_name.
 * Casamento case-insensitive com normalização de acentos.
 */
export function extractMentionedUserIds(content: string, profiles: MentionProfile[]): string[] {
  if (!content) return [];
  const norm = (s: string) =>
    s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const ids = new Set<string>();
  const regex = /@([A-Za-zÀ-ſ][\wÀ-ſ\s]+?)(?=[\s\W]|$)/g;
  const matches = content.match(regex) || [];
  for (const raw of matches) {
    const candidate = norm(raw.slice(1));
    // tenta achar um profile cujo nome inteiro casa OU cujo nome começa com o candidato
    let found = profiles.find((p) => norm(p.full_name) === candidate);
    if (!found) {
      // tenta prefixo mais longo
      found = profiles
        .filter((p) => candidate.startsWith(norm(p.full_name)))
        .sort((a, b) => b.full_name.length - a.full_name.length)[0];
    }
    if (found) ids.add(found.user_id);
  }
  return Array.from(ids);
}

function getInitials(name: string) {
  return name.split(" ").filter(Boolean).map((n) => n[0]).slice(0, 2).join("").toUpperCase();
}

export default function NotesWithMentions({
  value,
  onChange,
  profiles,
  placeholder = "Adicione uma nota interna... Use @ para mencionar alguém.",
  rows = 3,
  className,
  disabled,
}: NotesWithMentionsProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? profiles
      : profiles.filter((p) => p.full_name.toLowerCase().includes(q));
    return list.slice(0, 8);
  }, [profiles, query]);

  useEffect(() => setHighlight(0), [query]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    const caret = e.target.selectionStart ?? v.length;
    onChange(v, extractMentionedUserIds(v, profiles));

    // detecta @palavra antes do cursor
    const before = v.slice(0, caret);
    const m = before.match(/(?:^|\s)@([A-Za-zÀ-ſ][\wÀ-ſ]*)?$/);
    if (m) {
      setQuery(m[1] || "");
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const insertMention = (p: MentionProfile) => {
    const ta = ref.current;
    if (!ta) return;
    const caret = ta.selectionStart ?? ta.value.length;
    const before = ta.value.slice(0, caret);
    const after = ta.value.slice(caret);
    const replaced = before.replace(/(?:^|\s)@([A-Za-zÀ-ſ][\wÀ-ſ]*)?$/, (full) => {
      const lead = full.startsWith("@") ? "" : full[0];
      return `${lead}@${p.full_name} `;
    });
    const next = replaced + after;
    onChange(next, extractMentionedUserIds(next, profiles));
    setOpen(false);
    setQuery("");
    requestAnimationFrame(() => {
      const newCaret = replaced.length;
      ta.focus();
      ta.setSelectionRange(newCaret, newCaret);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => (h + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => (h - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      insertMention(filtered[highlight]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className={cn("relative", className)}>
      <Popover open={open && filtered.length > 0} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Textarea
            ref={ref}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            rows={rows}
            disabled={disabled}
            className="resize-none text-sm"
          />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          side="bottom"
          className="w-64 p-1"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="text-[10px] uppercase font-semibold text-muted-foreground px-2 py-1">
            Mencionar
          </div>
          {filtered.map((p, idx) => (
            <button
              type="button"
              key={p.user_id}
              onMouseDown={(e) => {
                e.preventDefault();
                insertMention(p);
              }}
              className={cn(
                "w-full flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-left",
                idx === highlight ? "bg-accent" : "hover:bg-accent/60"
              )}
            >
              <Avatar className="h-6 w-6">
                <AvatarFallback className="text-[10px]">
                  {getInitials(p.full_name || "?")}
                </AvatarFallback>
              </Avatar>
              <span className="truncate">{p.full_name}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="text-xs text-muted-foreground px-2 py-3 text-center">
              Nenhum usuário
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
