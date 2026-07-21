import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";

const KEY = "comercial_allowed_users";

function parseIds(value: any): string[] {
  try {
    const raw = typeof value === "string" ? JSON.parse(value) : value;
    if (Array.isArray(raw)) return raw.filter((x) => typeof x === "string");
    if (raw && Array.isArray(raw.user_ids)) return raw.user_ids;
  } catch {}
  return [];
}

export function useComercialAllowedIds() {
  const [ids, setIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("system_settings")
      .select("value")
      .eq("key", KEY)
      .maybeSingle();
    setIds(parseIds((data as any)?.value));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (nextIds: string[]) => {
    const value = JSON.stringify({ user_ids: nextIds });
    const { error } = await supabase
      .from("system_settings")
      .upsert({ key: KEY, value }, { onConflict: "key" });
    if (!error) setIds(nextIds);
    return { error };
  };

  return { ids, loading, save, reload: load };
}

export function useComercialAccess() {
  const { user } = useAuth();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const { ids, loading } = useComercialAllowedIds();

  const hasComercialAccess =
    isAdmin || (!!user?.id && ids.includes(user.id));

  return { hasComercialAccess, loading: loading || roleLoading };
}
