import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface ProfileData {
  id: string;
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  birth_date: string | null;
  join_date: string | null;
  phone: string | null;
  cpf: string | null;
  cep: string | null;
  address: string | null;
  address_number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  approved: boolean;
  created_at: string;
  updated_at: string;
}

export function useProfile(userId?: string) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  const targetUserId = userId || user?.id;

  const fetchProfile = useCallback(async (retry = true) => {
      if (!targetUserId) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", targetUserId)
        .maybeSingle();

      if (!error && data) {
        setProfile(data as unknown as ProfileData);
      } else if (!error && !data && retry) {
        await new Promise((resolve) => window.setTimeout(resolve, 700));
        return fetchProfile(false);
      } else if (error) {
        console.error("[useProfile] Falha ao carregar perfil", error.message);
      }
      setLoading(false);
    }, [targetUserId]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const updateProfile = async (updates: Partial<ProfileData>) => {
    if (!targetUserId) return { error: new Error("No user") };

    const { error } = await supabase
      .from("profiles")
      .update(updates as any)
      .eq("user_id", targetUserId);

    if (!error) {
      setProfile((prev) => prev ? { ...prev, ...updates } : null);
    }
    return { error };
  };

  const uploadAvatar = async (file: File) => {
    if (!targetUserId) return { error: new Error("No user"), url: null };

    const fileExt = file.name.split(".").pop();
    const filePath = `${targetUserId}/avatar.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true });

    if (uploadError) return { error: uploadError, url: null };

    const { data: { publicUrl } } = supabase.storage
      .from("avatars")
      .getPublicUrl(filePath);

    const avatarUrl = `${publicUrl}?t=${Date.now()}`;
    await updateProfile({ avatar_url: avatarUrl });
    return { error: null, url: avatarUrl };
  };

  return { profile, loading, updateProfile, uploadAvatar, refetch: () => fetchProfile(false) };
}
