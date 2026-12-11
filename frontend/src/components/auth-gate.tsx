"use client";

import { createContext, FormEvent, ReactNode, useContext, useEffect, useState } from "react";
import Image from "next/image";
import { Eye, EyeOff, LockKeyhole, Mail, UserRound, Sparkles } from "lucide-react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase";

const API_TOKEN_KEY = "docintel_access_token";
const AuthContext = createContext<{ email: string; fullName: string; signOut: () => Promise<void> } | null>(null);

export function usePaperPulseAuth() {
  return useContext(AuthContext);
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup" | "forgot" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [recoverySession, setRecoverySession] = useState(false);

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
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === "PASSWORD_RECOVERY") {
        setRecoverySession(true);
        setMode("reset");
        setMessage("");
      }
      if (nextSession?.access_token) {
        window.sessionStorage.setItem(API_TOKEN_KEY, nextSession.access_token);
      } else {
        window.sessionStorage.removeItem(API_TOKEN_KEY);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (recoverySession) setMode("reset");
  }, [recoverySession]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true);
    setMessage("");
    try {
      const normalizedName = fullName.trim().replace(/\s+/g, " ");
      if (mode === "forgot") {
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setMessage("Password reset instructions sent. Check your email.");
      } else if (mode === "reset") {
        if (!recoverySession) throw new Error("Open the password reset link from your email before choosing a new password.");
        if (password.length < 8) throw new Error("Use at least 8 characters for your new password.");
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        await client.auth.signOut();
        setPassword("");
        setRecoverySession(false);
        setMode("signin");
        setMessage("Password updated. Sign in with your new password.");
      } else if (mode === "signin") {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setSigningIn(true);
        await new Promise((resolve) => window.setTimeout(resolve, 1100));
        setSigningIn(false);
      } else {
        if (!normalizedName) throw new Error("Enter your full name to continue.");
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: normalizedName } },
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
    setSigningOut(true);
    setPassword("");
    setFullName("");
    setEmail("");
    setMessage("");
    setShowPassword(false);
    if (client) await client.auth.signOut();
    window.sessionStorage.removeItem(API_TOKEN_KEY);
    await new Promise((resolve) => window.setTimeout(resolve, 1500));
    setSigningOut(false);
  }

  if (!ready) {
    return <main className="auth-screen"><p>Loading secure workspace…</p></main>;
  }

  if (signingOut) return <ThankYouScreen message="Your workspace is safely signed out. See you again soon." />;
  if (signingIn) return <ThankYouScreen message="Thanks for using PaperPulse. Preparing your workspace…" />;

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
          <div className="auth-brand-row"><div className="auth-brand-mark" aria-hidden="true">P</div><div className="auth-brand">PAPERPULSE <span>SECURE WORKSPACE</span></div><span className="auth-secure-tag">PRIVATE WORKSPACE</span></div>
          <h1>{mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Choose a new password"}</h1>
          <p>{mode === "signin" ? "Sign in to continue to your document workspace." : mode === "signup" ? "Create an account to organize and review documents securely." : mode === "forgot" ? "Enter your email and we’ll send a secure reset link." : "Your new password must contain at least 8 characters."}</p>
          <form className="auth-form" onSubmit={submit}>
            {mode === "signup" && <><label htmlFor="auth-full-name">Full name</label><div className="auth-input-wrap"><UserRound aria-hidden="true" /><input id="auth-full-name" type="text" autoComplete="name" minLength={2} maxLength={100} required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" /></div></>}
            <label htmlFor="auth-email">Email address</label>
            <div className="auth-input-wrap"><Mail aria-hidden="true" /><input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></div>
            {mode !== "forgot" && <><label htmlFor="auth-password">{mode === "reset" ? "New password" : "Password"}</label><div className="auth-input-wrap"><LockKeyhole aria-hidden="true" /><input id="auth-password" type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "reset" ? "Choose a new password" : "Enter your password"} /><button className="auth-password-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff /> : <Eye />}</button></div></>}
            {message && <p className="auth-message" role="alert">{message}</p>}
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? <><span className="auth-spinner" aria-hidden="true" />Working…</> : mode === "signin" ? "Sign in to PaperPulse" : mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Update password"}</button>
          </form>
          {mode === "signin" && <button className="auth-mode auth-forgot" type="button" onClick={() => { setMode("forgot"); setMessage(""); }}>{"Forgot password?"}</button>}
          {mode !== "reset" && <button className="auth-mode" type="button" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setMessage(""); }}>{mode === "signin" || mode === "forgot" ? "New to PaperPulse? Create an account" : "Already have an account? Sign in"}</button>}
          <p className="auth-copyright">© {new Date().getFullYear()} PaperPulse · Created by Tansiv Jubayer</p>
        </section>
      </main>
    );
  }

  const savedName = session.user.user_metadata?.full_name;
  const fallbackName = session.user.email?.split("@")[0]?.replace(/[._-]+/g, " ").replace(/\b\w/g, (letter: string) => letter.toUpperCase()) ?? "Account";
  return <AuthContext.Provider value={{ email: session.user.email ?? "Account", fullName: typeof savedName === "string" && savedName.trim() ? savedName.trim() : fallbackName, signOut }}>{children}</AuthContext.Provider>;
}

function ThankYouScreen({ message }: { message: string }) {
  return <main className="auth-screen signout-screen" aria-live="polite">
    <section className="signout-card" role="status">
      <div className="signout-orbit" aria-hidden="true"><Sparkles className="h-4 w-4" /></div>
      <div className="signout-app-icon" aria-hidden="true"><Image src="/paperpulse-icon.png" alt="" width={88} height={88} priority /></div>
      <p className="signout-eyebrow">PaperPulse workspace</p>
      <h1 className="signout-title"><span>Thank</span> <span>you</span></h1>
      <p className="signout-message">{message}</p>
      <div className="signout-progress" aria-hidden="true"><span /></div>
    </section>
  </main>;
}
