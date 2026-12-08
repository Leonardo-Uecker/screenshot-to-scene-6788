import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LoadingBlock, PageShell, PageTitle, UserAvatar } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { uploadImage } from "@/lib/upload";

export const Route = createFileRoute("/_authenticated/conta")({
  head: () => ({
    meta: [
      { title: "Minha conta — GTA VI WIKI" },
      { name: "description", content: "Edite sua foto, nome e biografia na GTA VI WIKI." },
      { property: "og:title", content: "Minha conta — GTA VI WIKI" },
      { property: "og:description", content: "Configurações do seu perfil na GTA VI WIKI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  const { userId } = Route.useRouteContext();
  const { t } = useI18n();
  const { profile, user } = useAuth();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (profile && loadedFor.current !== profile.id) {
      loadedFor.current = profile.id;
      setDisplayName(profile.display_name ?? "");
      setBio(profile.bio);
      setAvatar(profile.avatar_url);
    }
  }, [profile]);

  if (!profile) {
    return (
      <PageShell>
        <LoadingBlock />
      </PageShell>
    );
  }

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      setAvatar(await uploadImage(file, userId));
    } catch {
      toast.error(t("editor.uploadError"));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ display_name: displayName.trim() || null, bio: bio.trim(), avatar_url: avatar }).eq("id", userId);
    setBusy(false);
    if (error) return void toast.error(t("common.error"));
    toast.success(t("account.saved"));
    void queryClient.invalidateQueries({ queryKey: ["me", "account"] });
  };

  return (
    <PageShell className="max-w-2xl">
      <PageTitle
        title={t("account.title")}
        subtitle={user?.email ?? ""}
        action={
          <Button asChild variant="outline">
            <Link to="/perfil/$username" params={{ username: profile.username }}>
              {t("nav.profile")}
            </Link>
          </Button>
        }
      />
      <form onSubmit={(e) => void save(e)} className="space-y-6 rounded-2xl border bg-card p-6 shadow-card">
        <div className="flex items-center gap-5">
          <UserAvatar user={{ username: profile.username, avatar_url: avatar }} className="size-20 text-2xl" />
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t("account.avatar")}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? t("editor.uploading") : t("account.changePhoto")}
            </Button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="username">{t("auth.username")}</Label>
          <Input id="username" value={`@${profile.username}`} readOnly disabled />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="displayName">{t("account.displayName")}</Label>
          <Input id="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bio">{t("account.bio")}</Label>
          <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} rows={4} />
          <p className="text-right text-xs text-muted-foreground">{bio.length}/500</p>
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="hero" disabled={busy}>
            {busy ? t("common.loading") : t("common.save")}
          </Button>
        </div>
      </form>
    </PageShell>
  );
}
