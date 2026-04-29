import { useEffect, useState, useCallback } from "react";

/**
 * Persiste filtros em localStorage com chave única por tela.
 * Hidrata no mount, salva em mudança.
 */
export function usePersistedFilters<T extends Record<string, any>>(key: string, defaultValues: T) {
  const storageKey = `filters:${key}`;
  const [filters, setFiltersState] = useState<T>(() => {
    if (typeof window === "undefined") return defaultValues;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return defaultValues;
      return { ...defaultValues, ...JSON.parse(raw) };
    } catch {
      return defaultValues;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(filters));
    } catch {}
  }, [storageKey, filters]);

  const setFilters = useCallback((updater: Partial<T> | ((prev: T) => T)) => {
    setFiltersState((prev) => (typeof updater === "function" ? (updater as any)(prev) : { ...prev, ...updater }));
  }, []);

  const reset = useCallback(() => setFiltersState(defaultValues), [defaultValues]);

  return { filters, setFilters, reset };
}
