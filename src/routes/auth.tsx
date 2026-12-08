import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n, type TKey } from "@/lib/i18n";

const MODES = ["login", "signup", "forgot"] as const;
type Mode = (typeof MODES)[number];

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ mode: z.enum(MODES).optional(), redirect: z.string().max(500).optional() }),
  head: () => ({
    meta: [
      { title: "Entrar ou criar conta — GTA VI WIKI" },
      { name: "description", content: "Entre ou crie sua conta na GTA VI WIKI para favoritar, comentar e escrever artigos." },
      { property: "og:title", content: "Entrar ou criar conta — GTA VI WIKI" },
      { property: "og:description", content: "Participe da comunidade GTA VI WIKI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

/** Only same-site paths are accepted as a place to return to. */
function safePath(value: string | undefined): string {
  if (!value) return "/";
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return "/";
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}

function GoogleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const search = Route.useSearch();
  const mode: Mode = search.mode ?? "login";
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user, ready } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (ready && user) void navigate({ href: safePath(search.redirect), replace: true });
  }, [ready, user, navigate, search.redirect]);

  useEffect(() => {
    setError(null);
    setNotice(null);
  }, [mode]);

  const titles: Record<Mode, TKey> = { login: "auth.loginTitle", signup: "auth.signupTitle", forgot: "auth.forgotTitle" };
  const setMode = (m: Mode) => navigate({ to: "/auth", search: { ...(m !== "login" ? { mode: m } : {}), ...(search.redirect ? { redirect: search.redirect } : {}) }, replace: true });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === "login") {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) {
          setError(/not confirmed/i.test(err.message) ? t("auth.notConfirmed") : /invalid/i.test(err.message) ? t("auth.invalid") : err.message);
        }
      } else if (mode === "signup") {
        const name = username.trim().toLowerCase();
        if (!/^[a-z0-9_]{3,24}$/.test(name)) return void setError(t("auth.usernameHint"));
        if (password.length < 8) return void setError(t("auth.passwordMin"));
        const taken = await supabase.from("profiles").select("id").eq("username", name).maybeSingle();
        if (taken.data) return void setError(t("auth.usernameTaken"));
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin, data: { username: name } },
        });
        if (err) setError(err.message);
        else if (!data.session) setNotice(t("auth.checkEmail"));
      } else {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
        if (err) setError(err.message);
        else setNotice(t("auth.resetSent"));
      }
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    if (search.redirect) window.sessionStorage.setItem("gtavi-wiki-return", safePath(search.redirect));
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (result.error) toast.error(t("common.error"));
  };

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-14">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-card sm:p-8">
        <h1 className="text-2xl font-bold">{t(titles[mode])}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("auth.tagline")}</p>
        <div className="my-5 w-16 rounded-full hairline-sunset" />

        {mode !== "forgot" ? (
          <>
            <Button type="button" variant="google" size="lg" className="w-full gap-2.5 px-3" onClick={() => void google()}>
              <GoogleIcon /> {t("auth.google")}
            </Button>
            <div className="my-5 flex items-center gap-3 text-xs uppercase text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> {t("auth.or")} <span className="h-px flex-1 bg-border" />
            </div>
          </>
        ) : null}

        <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate={false}>
          {mode === "signup" ? (
            <div className="space-y-1.5">
              <Label htmlFor="username">{t("auth.username")}</Label>
              <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required minLength={3} maxLength={24} />
              <p className="text-xs text-muted-foreground">{t("auth.usernameHint")}</p>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="email">{t("auth.email")}</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={255} />
          </div>
          {mode !== "forgot" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{t("auth.password")}</Label>
                {mode === "login" ? (
                  <button type="button" onClick={() => void setMode("forgot")} className="text-xs text-primary hover:underline">
                    {t("auth.forgotLink")}
                  </button>
                ) : null}
              </div>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                minLength={mode === "signup" ? 8 : 1}
                maxLength={72}
              />
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="rounded-md border border-success/50 bg-success/10 px-3 py-2 text-sm">
              {notice}
            </p>
          ) : null}

          <Button type="submit" variant="hero" size="lg" className="w-full" disabled={busy}>
            {busy ? t("common.loading") : t(mode === "login" ? "auth.loginBtn" : mode === "signup" ? "auth.signupBtn" : "auth.forgotBtn")}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {mode === "login" ? (
            <>
              {t("auth.noAccount")}{" "}
              <button onClick={() => void setMode("signup")} className="font-medium text-primary hover:underline">
                {t("nav.signup")}
              </button>
            </>
          ) : mode === "signup" ? (
            <>
              {t("auth.hasAccount")}{" "}
              <button onClick={() => void setMode("login")} className="font-medium text-primary hover:underline">
                {t("nav.login")}
              </button>
            </>
          ) : (
            <button onClick={() => void setMode("login")} className="font-medium text-primary hover:underline">
              {t("auth.backToLogin")}
            </button>
          )}
        </p>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link to="/" className="hover:underline">
            GTA VI WIKI
          </Link>
        </p>
      </div>
    </main>
  );
}
