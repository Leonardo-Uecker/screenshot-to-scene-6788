import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArticleGrid, EmptyState, ErrorBlock, LoadingBlock, PageShell, PageTitle } from "@/components/wiki";
import { pick, useI18n } from "@/lib/i18n";
import { categoriesQuery, searchQuery } from "@/lib/wiki-queries";

export const Route = createFileRoute("/busca")({
  validateSearch: z.object({ q: z.string().max(100).optional(), cat: z.string().max(80).optional() }),
  head: () => ({
    meta: [
      { title: "Pesquisa — GTA VI WIKI" },
      { name: "description", content: "Pesquise personagens, veículos, cidades, missões, curiosidades e notícias na enciclopédia de GTA VI." },
      { property: "og:title", content: "Pesquisa — GTA VI WIKI" },
      { property: "og:description", content: "Pesquise em toda a enciclopédia de GTA VI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SearchPage,
});

function SearchPage() {
  const { q = "", cat } = Route.useSearch();
  const navigate = useNavigate({ from: "/busca" });
  const { t, lang } = useI18n();
  const [value, setValue] = useState(q);
  useEffect(() => setValue(q), [q]);

  const categories = useQuery(categoriesQuery);
  const results = useQuery({ ...searchQuery(q.trim(), cat), enabled: q.trim().length >= 2 });

  return (
    <PageShell>
      <PageTitle title={t("search.title")} />
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const next = value.trim();
          navigate({ search: { ...(next ? { q: next } : {}), ...(cat ? { cat } : {}) } });
        }}
        className="mb-8 flex flex-col gap-3 sm:flex-row"
      >
        <div className="flex h-12 flex-1 items-center gap-2 rounded-full border bg-background/70 pl-5 pr-2 focus-within:border-primary">
          <Search className="size-5 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t("search.placeholder")}
            aria-label={t("search.button")}
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
          />
          <button type="submit" className="h-9 rounded-full bg-gradient-sunset px-5 text-sm font-semibold text-primary-foreground">
            {t("search.button")}
          </button>
        </div>
        <Select
          value={cat ?? "all"}
          onValueChange={(v) => navigate({ search: { ...(q ? { q } : {}), ...(v !== "all" ? { cat: v } : {}) } })}
        >
          <SelectTrigger className="h-12 rounded-full px-5 sm:w-72" aria-label={t("editor.category")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("search.allCategories")}</SelectItem>
            {(categories.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.slug}>
                {pick(lang, c.name_pt, c.name_en)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </form>

      {q.trim().length < 2 ? (
        <EmptyState text={t("search.hint")} />
      ) : results.isLoading ? (
        <LoadingBlock />
      ) : results.isError ? (
        <ErrorBlock onRetry={() => void results.refetch()} />
      ) : (results.data ?? []).length === 0 ? (
        <EmptyState text={t("search.noResults")} />
      ) : (
        <>
          <p className="mb-5 text-sm text-muted-foreground">
            {t("search.resultsFor")} <strong className="text-foreground">“{q}”</strong>: {results.data!.length}
          </p>
          <ArticleGrid articles={results.data!} />
        </>
      )}
    </PageShell>
  );
}
