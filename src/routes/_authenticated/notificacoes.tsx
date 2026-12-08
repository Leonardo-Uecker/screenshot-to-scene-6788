import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, MessageCircle, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState, ErrorBlock, LoadingBlock, PageShell, PageTitle } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";
import { useI18n, type TKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/notificacoes")({
  head: () => ({
    meta: [
      { title: "Notificações — GTA VI WIKI" },
      { name: "description", content: "Avisos sobre seus artigos e comentários na GTA VI WIKI." },
      { property: "og:title", content: "Notificações — GTA VI WIKI" },
      { property: "og:description", content: "Suas notificações na GTA VI WIKI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NotificationsPage,
});

type Row = { id: string; type: string; title: string; body: string | null; read: boolean; created_at: string; article: { slug: string } | null };

const KIND: Record<string, { key: TKey; Icon: typeof CheckCircle2; cls: string }> = {
  article_approved: { key: "notif.approved", Icon: CheckCircle2, cls: "text-success" },
  article_rejected: { key: "notif.rejected", Icon: XCircle, cls: "text-destructive" },
  new_comment: { key: "notif.comment", Icon: MessageCircle, cls: "text-neon-blue" },
};

function NotificationsPage() {
  const { userId } = Route.useRouteContext();
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const key = ["me", "notifications", userId];

  const list = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, type, title, body, read, created_at, article:articles(slug)")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as unknown as Row[];
    },
  });

  const markAll = async () => {
    await supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("read", false);
    void queryClient.invalidateQueries({ queryKey: ["me"] });
  };
  const markOne = async (id: string) => {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
    void queryClient.invalidateQueries({ queryKey: ["me"] });
  };

  const hasUnread = (list.data ?? []).some((n) => !n.read);

  return (
    <PageShell className="max-w-3xl">
      <PageTitle
        title={t("notif.title")}
        action={
          hasUnread ? (
            <Button variant="outline" onClick={() => void markAll()}>
              {t("notif.markAll")}
            </Button>
          ) : undefined
        }
      />
      {list.isLoading ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorBlock onRetry={() => void list.refetch()} />
      ) : list.data!.length === 0 ? (
        <EmptyState text={t("notif.empty")} />
      ) : (
        <ul className="space-y-3">
          {list.data!.map((n) => {
            const kind = KIND[n.type];
            const Icon = kind?.Icon ?? MessageCircle;
            const body = (
              <>
                <Icon className={cn("mt-0.5 size-5 shrink-0", kind?.cls)} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{kind ? t(kind.key) : n.type}</span>
                  <span className="block truncate text-sm text-foreground/85">{n.title}</span>
                  {n.body ? <span className="mt-1 block text-sm text-muted-foreground">{n.body}</span> : null}
                  <span className="mt-1 block text-xs text-muted-foreground">{formatDate(n.created_at, lang)}</span>
                </span>
                {!n.read ? <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" aria-label="•" /> : null}
              </>
            );
            const cls = cn("flex w-full items-start gap-3 rounded-xl border bg-card p-4 text-left transition hover:border-primary/50", !n.read && "border-primary/40");
            return (
              <li key={n.id}>
                {n.article ? (
                  <Link to="/artigo/$slug" params={{ slug: n.article.slug }} onClick={() => void markOne(n.id)} className={cls}>
                    {body}
                  </Link>
                ) : (
                  <button onClick={() => void markOne(n.id)} className={cls}>
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </PageShell>
  );
}
