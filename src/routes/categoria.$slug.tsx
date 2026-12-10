import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArticleGrid, EmptyState, PageShell } from "@/components/wiki";
import { imageSrc } from "@/lib/format";
import { pick, useI18n } from "@/lib/i18n";
import { getCategoryPage } from "@/lib/wiki.functions";
import type { Reliability } from "@/lib/wiki-select";

export const Route = createFileRoute("/categoria/$slug")({
  loader: ({ params }) => getCategoryPage({ data: { slug: params.slug } }),
  head: ({ loaderData }) => {
    const c = loaderData?.category;
    const title = c ? `${c.name_pt} — GTA VI WIKI` : "Categoria — GTA VI WIKI";
    const description = c?.description_pt || "Categoria da enciclopédia de GTA VI.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        ...(c ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: CategoryPage,
});

type Sort = "recent" | "popular" | "az";

function CategoryPage() {
  const data = Route.useLoaderData();
  const { t, lang } = useI18n();
  const [sort, setSort] = useState<Sort>("recent");
  const [filter, setFilter] = useState<Reliability | "all">("all");

  const articles = useMemo(() => {
    const list = (data?.articles ?? []).filter((a) => filter === "all" || a.reliability === filter);
    if (sort === "popular") return [...list].sort((a, b) => b.likes_count - a.likes_count);
    if (sort === "az") return [...list].sort((a, b) => a.title.localeCompare(b.title, lang));
    return list;
  }, [data, sort, filter, lang]);

  if (!data) {
    return (
      <PageShell>
        <EmptyState
          text={t("cat.notFound")}
          action={
            <Button asChild variant="neon">
              <Link to="/categorias">{t("cat.allTitle")}</Link>
            </Button>
          }
        />
      </PageShell>
    );
  }
  const c = data.category;

  return (
    <main className="flex-1">
      <section className="relative isolate overflow-hidden border-b">
        {imageSrc(c.image_url) ? <img src={imageSrc(c.image_url)!} alt="" className="absolute inset-0 -z-10 size-full object-cover" /> : null}
        <div className="absolute inset-0 -z-10 scrim-full" />
        <div className="mx-auto max-w-7xl px-4 pb-10 pt-24 sm:px-6 sm:pt-32 lg:px-8">
          <Link to="/categorias" className="text-xs font-semibold uppercase tracking-widest text-primary hover:underline">
            {t("nav.categories")}
          </Link>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold sm:text-5xl">{pick(lang, c.name_pt, c.name_en)}</h1>
          <p className="mt-3 max-w-2xl text-foreground/80">{pick(lang, c.description_pt, c.description_en)}</p>
        </div>
      </section>

      <PageShell>
        <div className="mb-8 flex flex-wrap items-end gap-4">
          <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
            {t("cat.filter")}
            <Select value={filter} onValueChange={(v) => setFilter(v as Reliability | "all")}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("cat.filterAll")}</SelectItem>
                <SelectItem value="official">{t("rel.official")}</SelectItem>
                <SelectItem value="unconfirmed">{t("rel.unconfirmed")}</SelectItem>
                <SelectItem value="theory">{t("rel.theory")}</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
            {t("cat.sort")}
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">{t("cat.sortRecent")}</SelectItem>
                <SelectItem value="popular">{t("cat.sortPopular")}</SelectItem>
                <SelectItem value="az">{t("cat.sortAz")}</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <p className="ml-auto text-sm text-muted-foreground">
            {articles.length} {articles.length === 1 ? t("common.article") : t("common.articles")}
          </p>
        </div>

        {articles.length ? (
          <ArticleGrid articles={articles} />
        ) : (
          <EmptyState
            text={t("cat.empty")}
            action={
              <Button asChild variant="neon">
                <Link to="/escrever">{t("cat.beFirst")}</Link>
              </Button>
            }
          />
        )}
      </PageShell>
    </main>
  );
}
