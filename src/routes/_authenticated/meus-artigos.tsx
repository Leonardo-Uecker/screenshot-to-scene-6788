import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Eye, PenLine, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { EmptyState, ErrorBlock, LoadingBlock, PageShell, PageTitle, ReliabilityBadge, StatusBadge } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, imageSrc } from "@/lib/format";
import { pick, useI18n } from "@/lib/i18n";
import { CARD_SELECT, type ArticleCardData } from "@/lib/wiki-select";

export const Route = createFileRoute("/_authenticated/meus-artigos")({
  head: () => ({
    meta: [
      { title: "Meus artigos — GTA VI WIKI" },
      { name: "description", content: "Seus rascunhos, artigos aguardando aprovação e artigos publicados na GTA VI WIKI." },
      { property: "og:title", content: "Meus artigos — GTA VI WIKI" },
      { property: "og:description", content: "Gerencie os artigos que você escreveu." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MyArticlesPage,
});

type Row = ArticleCardData & { rejection_reason: string | null };

function MyArticlesPage() {
  const { userId } = Route.useRouteContext();
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const key = ["me", "my-articles", userId];

  const list = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("articles").select(`${CARD_SELECT}, rejection_reason`).eq("author_id", userId).order("updated_at", { ascending: false });
      if (error) throw error;
      return data as unknown as Row[];
    },
  });

  const remove = async (id: string) => {
    if (!window.confirm(t("common.confirmDelete"))) return;
    const { error } = await supabase.from("articles").delete().eq("id", id);
    if (error) return void toast.error(t("common.error"));
    void queryClient.invalidateQueries({ queryKey: key });
  };

  return (
    <PageShell className="max-w-5xl">
      <PageTitle
        title={t("my.title")}
        action={
          <Button asChild variant="hero">
            <Link to="/escrever">
              <Plus /> {t("my.new")}
            </Link>
          </Button>
        }
      />
      {list.isLoading ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorBlock onRetry={() => void list.refetch()} />
      ) : list.data!.length === 0 ? (
        <EmptyState
          text={t("my.empty")}
          action={
            <Button asChild variant="neon">
              <Link to="/escrever">{t("nav.write")}</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {list.data!.map((a) => (
            <li key={a.id} className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
              <img src={imageSrc(a.cover_url ?? a.category?.image_url) ?? ""} alt="" loading="lazy" className="aspect-video w-full rounded-lg bg-muted object-cover sm:w-40" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={a.status} />
                  <ReliabilityBadge value={a.reliability} />
                </div>
                <h2 className="truncate font-sans text-base font-semibold tracking-normal">{a.title}</h2>
                <p className="text-xs text-muted-foreground">
                  {a.category ? pick(lang, a.category.name_pt, a.category.name_en) : ""} · {formatDate(a.created_at, lang)}
                </p>
                {a.status === "rejected" && a.rejection_reason ? (
                  <p className="text-sm text-muted-foreground">
                    {t("art.rejectedReason")}: {a.rejection_reason}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/artigo/$slug" params={{ slug: a.slug }}>
                    <Eye /> {t("common.view")}
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link to="/escrever" search={{ id: a.id }}>
                    <PenLine /> {t("common.edit")}
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" onClick={() => void remove(a.id)} aria-label={t("common.delete")}>
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
