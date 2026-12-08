import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ReportButton } from "@/components/article-actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock, UserAvatar } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type CommentRow = {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  author: { username: string; display_name: string | null; avatar_url: string | null } | null;
};

export function Comments({ articleId, enabled }: { articleId: string; enabled: boolean }) {
  const { t, lang } = useI18n();
  const { user, isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const key = ["comments", articleId];

  const list = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("comments")
        .select("id, content, created_at, user_id, author:profiles(username, display_name, avatar_url)")
        .eq("article_id", articleId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as unknown as CommentRow[];
    },
  });

  const send = async () => {
    const content = text.trim();
    if (!user || !content) return;
    setBusy(true);
    const { error } = await supabase.from("comments").insert({ article_id: articleId, user_id: user.id, content });
    setBusy(false);
    if (error) return void toast.error(t("common.error"));
    setText("");
    void queryClient.invalidateQueries({ queryKey: key });
  };

  const remove = async (id: string) => {
    if (!window.confirm(t("common.confirmDelete"))) return;
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) return void toast.error(t("common.error"));
    void queryClient.invalidateQueries({ queryKey: key });
  };

  return (
    <section aria-labelledby="comentarios" className="space-y-6">
      <h2 id="comentarios" className="text-xl font-semibold">
        {t("art.comments")} {list.data ? `(${list.data.length})` : ""}
      </h2>

      {!enabled ? null : user ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="space-y-3 rounded-xl border bg-card p-4"
        >
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={3} placeholder={t("art.commentPlaceholder")} aria-label={t("art.commentPlaceholder")} />
          <div className="flex justify-end">
            <Button type="submit" disabled={busy || !text.trim()}>
              {t("art.commentSend")}
            </Button>
          </div>
        </form>
      ) : (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          {t("art.commentLogin")}{" "}
          <Link to="/auth" className="font-medium text-primary hover:underline">
            {t("nav.login")}
          </Link>
        </p>
      )}

      {list.isLoading ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorBlock onRetry={() => void list.refetch()} />
      ) : list.data!.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("art.noComments")}</p>
      ) : (
        <ul className="space-y-4">
          {list.data!.map((c) => (
            <li key={c.id} className="flex gap-3">
              <UserAvatar user={c.author} className="mt-1 size-9" />
              <div className="min-w-0 flex-1 rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center gap-x-2 text-sm">
                  {c.author ? (
                    <Link to="/perfil/$username" params={{ username: c.author.username }} className="font-semibold hover:text-primary">
                      {c.author.display_name || c.author.username}
                    </Link>
                  ) : null}
                  <time className="text-xs text-muted-foreground" dateTime={c.created_at}>
                    {formatDate(c.created_at, lang)}
                  </time>
                </div>
                <p className="mt-1.5 whitespace-pre-line break-words text-sm text-foreground/90">{c.content}</p>
                <div className="mt-2 flex items-center gap-4">
                  {user?.id !== c.user_id ? <ReportButton compact target={{ comment_id: c.id }} /> : null}
                  {user && (user.id === c.user_id || isStaff) ? (
                    <button onClick={() => void remove(c.id)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive">
                      <Trash2 className="size-3.5" aria-hidden="true" /> {t("common.delete")}
                    </button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
