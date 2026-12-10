import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bookmark, Flag, Heart, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function useLoginPrompt() {
  const { t } = useI18n();
  return () =>
    toast(t("art.loginRequired"), {
      action: (
        <Link to="/auth" className="ml-auto rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
          {t("nav.login")}
        </Link>
      ),
    });
}

function useToggle(table: "likes" | "favorites", articleId: string, initialCount: number) {
  const { user } = useAuth();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const prompt = useLoginPrompt();
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const key = ["me", table, articleId, user?.id];

  const mine = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from(table).select("article_id").eq("article_id", articleId).eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  const active = !!user && mine.data === true;

  const toggle = async () => {
    if (!user) {
      prompt();
      return;
    }
    if (busy || mine.isLoading) return;
    setBusy(true);
    const next = !active;
    const res = next
      ? await supabase.from(table).insert({ article_id: articleId, user_id: user.id })
      : await supabase.from(table).delete().eq("article_id", articleId).eq("user_id", user.id);
    setBusy(false);
    if (res.error) {
      toast.error(t("common.error"));
      return;
    }
    queryClient.setQueryData(key, next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    if (table === "favorites") {
      toast.success(t(next ? "fav.added" : "fav.removed"));
      void queryClient.invalidateQueries({ queryKey: ["me", "favorites-list"] });
    }
  };

  return { active, count, toggle, busy };
}

export function ArticleActions({ articleId, title, likes, favorites, disabled }: { articleId: string; title: string; likes: number; favorites: number; disabled?: boolean }) {
  const { t } = useI18n();
  const like = useToggle("likes", articleId, likes);
  const fav = useToggle("favorites", articleId, favorites);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success(t("art.copied"));
      }
    } catch {
      /* the visitor closed the share sheet */
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant={like.active ? "default" : "outline"} onClick={() => void like.toggle()} disabled={disabled || like.busy} aria-pressed={like.active}>
        <Heart className={cn(like.active && "fill-current")} /> {t(like.active ? "art.liked" : "art.like")} · {like.count}
      </Button>
      <Button variant={fav.active ? "default" : "outline"} onClick={() => void fav.toggle()} disabled={disabled || fav.busy} aria-pressed={fav.active}>
        <Bookmark className={cn(fav.active && "fill-current")} /> {t(fav.active ? "art.favorited" : "art.favorite")} · {fav.count}
      </Button>
      <Button variant="outline" onClick={() => void share()}>
        <Share2 /> {t("art.share")}
      </Button>
      <ReportButton target={{ article_id: articleId }} />
    </div>
  );
}

export function ReportButton({ target, compact }: { target: { article_id: string } | { comment_id: string }; compact?: boolean }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const prompt = useLoginPrompt();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!user || reason.trim().length < 3) return;
    setBusy(true);
    const { error } = await supabase.from("reports").insert({ reporter_id: user.id, reason: reason.trim(), ...target });
    setBusy(false);
    if (error) return void toast.error(t("common.error"));
    toast.success(t("art.reportSent"));
    setReason("");
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o && !user) {
          prompt();
          return;
        }
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        {compact ? (
          <button className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <Flag className="size-3.5" aria-hidden="true" /> {t("art.report")}
          </button>
        ) : (
          <Button variant="ghost">
            <Flag /> {t("art.report")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("art.reportTitle")}</DialogTitle>
        </DialogHeader>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={4} placeholder={t("art.reportReason")} aria-label={t("art.reportReason")} />
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void send()} disabled={busy || reason.trim().length < 3}>
            {t("common.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
