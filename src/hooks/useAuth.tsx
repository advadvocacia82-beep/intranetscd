import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { publicAppUrl } from "@/config/publicAppUrl";
import { oauthReturnPath } from "@/lib/oauth-return-path";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string, extraData?: Record<string, string>, next?: string) => Promise<{ error: Error | null; needsEmailConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  resendConfirmation: (email: string, next?: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, fullName: string, extraData?: Record<string, string>, next?: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, ...extraData },
        emailRedirectTo: `${publicAppUrl()}/auth?next=${encodeURIComponent(oauthReturnPath(next))}`,
      },
    });
    return { error: error as Error | null, needsEmailConfirmation: !data.session };
  };

  const signIn = async (email: string, password: string) => {
    // Celulares costumam colocar letra maiúscula inicial ou espaço no fim do e-mail,
    // o que gerava "Email ou senha incorretos" mesmo com dados certos.
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    return { error: error as Error | null };
  };

  const resendConfirmation = async (email: string, next?: string) => {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${publicAppUrl()}/auth?next=${encodeURIComponent(oauthReturnPath(next))}` },
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    // scope: 'local' → invalida apenas a sessão deste dispositivo.
    // Sem isso, sair no celular derrubaria também a sessão do PC
    // (default do Supabase é 'global', revogando todos os refresh tokens do usuário).
    await supabase.auth.signOut({ scope: "local" });
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signUp, signIn, resendConfirmation, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
