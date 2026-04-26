import { useEffect, useRef } from "react";

/**
 * Prefixa o document.title com (N) quando há mensagens não lidas.
 * Restaura o título original quando o contador zera.
 */
export function useDocumentTitleUnread(unreadCount: number) {
  const baseTitleRef = useRef<string | null>(null);

  useEffect(() => {
    if (baseTitleRef.current === null) {
      baseTitleRef.current = document.title.replace(/^\(\d+\)\s+/, "");
    }
    const base = baseTitleRef.current;
    if (unreadCount > 0) {
      document.title = `(${unreadCount > 99 ? "99+" : unreadCount}) ${base}`;
    } else {
      document.title = base;
    }
  }, [unreadCount]);

  // Restaura ao desmontar
  useEffect(() => {
    return () => {
      if (baseTitleRef.current) document.title = baseTitleRef.current;
    };
  }, []);
}
