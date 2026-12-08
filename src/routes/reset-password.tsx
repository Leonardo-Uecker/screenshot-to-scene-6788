import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingBlock } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Definir nova senha — GTA VI WIKI" },
      { name: "description", content: "Defina uma nova senha para a sua conta na GTA VI WIKI." },
      { property: "og:title", content: "Definir nova senha — GTA VI WIKI" },
      { property: "og:description", content: "Recuperação de senha da GTA VI WIKI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // The recovery link signs the member in; give the session a moment to be picked up from the address.
    const isRecovery = window.location.hash.includes("type=recovery") || window.location.search.includes("code=");
    let tries = 0;
    let timer: number | undefined;
    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) return setState("ready");
      if (isRecovery && tries++ < 10) timer = window.setTimeout(() => void check(), 400);
      else setState("invalid");
    };
    void check();
    return () => window.clearTimeout(timer);
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError(t("auth.passwordMin"));
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(err.message);
    toast.success(t("auth.resetDone"));
    void navigate({ to: "/", replace: true });
  };

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-14">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-card sm:p-8">
        <h1 className="text-2xl font-bold">{t("auth.resetTitle")}</h1>
        <div className="my-5 w-16 rounded-full hairline-sunset" />
        {state === "checking" ? (
          <LoadingBlock />
        ) : state === "invalid" ? (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-muted-foreground">
              {t("auth.resetInvalid")}
            </p>
            <Button asChild variant="neon" className="w-full">
              <Link to="/auth" search={{ mode: "forgot" }}>
                {t("auth.forgotTitle")}
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">{t("auth.newPassword")}</Label>
              <Input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} maxLength={72} />
            </div>
            {error ? (
              <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm">
                {error}
              </p>
            ) : null}
            <Button type="submit" variant="hero" size="lg" className="w-full" disabled={busy}>
              {busy ? t("common.loading") : t("auth.resetBtn")}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
