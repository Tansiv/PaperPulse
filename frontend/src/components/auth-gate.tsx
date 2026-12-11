"use client";

import { createContext, FormEvent, ReactNode, useContext, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase";

const API_TOKEN_KEY = "docintel_access_token";
const AuthContext = createContext<{ email: string; signOut: () => Promise<void> } | null>(null);

export function usePaperPulseAuth() {
  return useContext(AuthContext);
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    setClient(supabase);
    if (!supabase) {
      setReady(true);
      return;
    }
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) setMessage(error.message);
      setSession(data.session);
      if (data.session?.access_token) {
        window.sessionStorage.setItem(API_TOKEN_KEY, data.session.access_token);
      } else {
        window.sessionStorage.removeItem(API_TOKEN_KEY);
      }
      setReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.access_token) {
        window.sessionStorage.setItem(API_TOKEN_KEY, nextSession.access_token);
      } else {
        window.sessionStorage.removeItem(API_TOKEN_KEY);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signin") {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) setMessage("Account created. Check your email to confirm it, then sign in.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (client) await client.auth.signOut();
    window.sessionStorage.removeItem(API_TOKEN_KEY);
  }

  if (!ready) {
    return <main className="auth-screen"><p>Loading secure workspace…</p></main>;
  }

  if (!client) {
    if (process.env.NODE_ENV === "development") return <>{children}</>;
    return (
      <main className="auth-screen">
        <section className="auth-card">
          <h1>PaperPulse sign-in is not configured</h1>
          <p>Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in the Vercel project, then redeploy.</p>
        </section>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="auth-screen">
        <section className="auth-card">
          <div className="auth-brand">PAPERPULSE <span>SECURE WORKSPACE</span></div>
          <h1>{mode === "signin" ? "Welcome back" : "Create your account"}</h1>
          <p>Sign in to access your private document workspace.</p>
          <form className="auth-form" onSubmit={submit}>
            <label htmlFor="auth-email">Email</label>
            <input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <label htmlFor="auth-password">Password</label>
            <input id="auth-password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
            {message && <p className="auth-message" role="status">{message}</p>}
            <button type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
          </form>
          <button className="auth-mode" type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(""); }}>
            {mode === "signin" ? "New to PaperPulse? Create an account" : "Already have an account? Sign in"}
          </button>
        </section>
      </main>
    );
  }

  return <AuthContext.Provider value={{ email: session.user.email ?? "Account", signOut }}>{children}</AuthContext.Provider>;
}
