import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { ArticleGrid, EmptyState, ErrorBlock, LoadingBlock, PageShell, PageTitle } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { CARD_SELECT, type ArticleCardData } from "@/lib/wiki-select";

export const Route = createFileRoute("/_authenticated/favoritos")({
  head: () => ({
    meta: [
      { title: "Meus favoritos — GTA VI WIKI" },
      { name: "description", content: "Os artigos que você salvou na GTA VI WIKI." },
      { property: "og:title", content: "Meus favoritos — GTA VI WIKI" },
      { property: "og:description", content: "Seus artigos favoritos de GTA VI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FavoritesPage,
});

function FavoritesPage() {
  const { userId } = Route.useRouteContext();
  const { t } = useI18n();
  const list = useQuery({
    queryKey: ["me", "favorites-list", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("favorites")
        .select(`created_at, article:articles(${CARD_SELECT})`)
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as unknown as { article: ArticleCardData | null }[]).map((r) => r.article).filter((a): a is ArticleCardData => !!a);
    },
  });

  return (
    <PageShell>
      <PageTitle title={t("fav.title")} />
      {list.isLoading ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorBlock onRetry={() => void list.refetch()} />
      ) : list.data!.length === 0 ? (
        <EmptyState
          text={t("fav.empty")}
          action={
            <Button asChild variant="neon">
              <Link to="/categorias">{t("home.explore")}</Link>
            </Button>
          }
        />
      ) : (
        <ArticleGrid articles={list.data!} />
      )}
    </PageShell>
  );
}
