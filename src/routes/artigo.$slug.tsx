import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Eye, PenLine, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";

import { ArticleActions } from "@/components/article-actions";
import { Comments } from "@/components/comments";
import { extractHeadings, RichContent } from "@/components/rich-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ArticleGrid, AuthorName, EmptyState, LoadingBlock, PageShell, ReliabilityBadge, SectionHeading, SpoilerBadge, StatusBadge, UserAvatar } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatDate, imageSrc, safeUrl } from "@/lib/format";
import { pick, useI18n } from "@/lib/i18n";
import { getArticle } from "@/lib/wiki.functions";
import { FULL_SELECT, type ArticleCardData, type ArticleFull } from "@/lib/wiki-select";

export const Route = createFileRoute("/artigo/$slug")({
  loader: ({ params }) => getArticle({ data: { slug: params.slug } }),
  head: ({ loaderData }) => {
    const a = loaderData?.article;
    if (!a) return { meta: [{ title: "Artigo — GTA VI WIKI" }, { name: "robots", content: "noindex" }] };
    const title = `${a.title} — GTA VI WIKI`;
    const description = a.summary || `Artigo da enciclopédia GTA VI WIKI sobre ${a.title}.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        ...(a.published_at ? [{ property: "article:published_time", content: a.published_at }] : []),
      ],
    };
  },
  component: ArticlePage,
});

function ArticlePage() {
  const loaded = Route.useLoaderData();
  const { slug } = Route.useParams();
  const { t } = useI18n();
  const { user, ready } = useAuth();

  // Drafts and articles awaiting approval are only visible to their author and to staff.
  const preview = useQuery({
    queryKey: ["me", "preview", slug, user?.id],
    enabled: !loaded && !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("articles").select(FULL_SELECT).eq("slug", slug).maybeSingle();
      if (error) throw error;
      return data as unknown as ArticleFull | null;
    },
  });

  const article = loaded?.article ?? preview.data ?? null;
  if (!article) {
    if (!loaded && (!ready || (user && preview.isLoading))) {
      return (
        <PageShell>
          <LoadingBlock />
        </PageShell>
      );
    }
    return (
      <PageShell>
        <EmptyState
          text={`${t("art.notFound")}. ${t("art.notFoundText")}`}
          action={
            <Button asChild variant="neon">
              <Link to="/categorias">{t("nav.categories")}</Link>
            </Button>
          }
        />
      </PageShell>
    );
  }
  return <ArticleView key={article.id} article={article} related={loaded?.related ?? []} />;
}

function ArticleView({ article, related }: { article: ArticleFull; related: ArticleCardData[] }) {
  const { t, lang } = useI18n();
  const { user, isAdmin } = useAuth();
  const [revealed, setRevealed] = useState(!article.has_spoiler);
  const [zoom, setZoom] = useState<{ url: string; caption: string } | null>(null);

  const headings = useMemo(() => extractHeadings(article.content), [article.content]);
  const images = useMemo(() => [...(article.images ?? [])].sort((a, b) => a.sort_order - b.sort_order), [article.images]);
  const sources = article.sources.split("\n").map((s) => s.trim()).filter(Boolean);
  const cover = imageSrc(article.cover_url ?? article.category?.image_url ?? null);
  const isPublic = article.status === "published";
  const canEdit = !!user && (user.id === article.author_id || isAdmin);

  return (
    <main className="flex-1">
      <header className="relative isolate overflow-hidden border-b">
        {cover ? <img src={cover} alt="" fetchPriority="high" className="absolute inset-0 -z-10 size-full object-cover" /> : null}
        <div className="absolute inset-0 -z-10 scrim-full" />
        <div className="mx-auto max-w-7xl px-4 pb-10 pt-28 sm:px-6 sm:pt-44 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            {article.category ? (
              <Link to="/categoria/$slug" params={{ slug: article.category.slug }} className="text-xs font-semibold uppercase tracking-widest text-primary hover:underline">
                {pick(lang, article.category.name_pt, article.category.name_en)}
              </Link>
            ) : null}
            <ReliabilityBadge value={article.reliability} />
            {article.has_spoiler ? <SpoilerBadge /> : null}
            {!isPublic ? <StatusBadge status={article.status} /> : null}
          </div>
          <h1 className="mt-3 max-w-4xl text-3xl font-bold leading-tight sm:text-5xl">{article.title}</h1>
          {article.summary ? <p className="mt-4 max-w-3xl text-lg text-foreground/80">{article.summary}</p> : null}
          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <UserAvatar user={article.author} className="size-9" />
            <span>
              {t("common.by")} <AuthorName author={article.author} />
            </span>
            <span aria-hidden="true">·</span>
            <time dateTime={article.published_at ?? article.created_at}>{formatDate(article.published_at ?? article.created_at, lang)}</time>
            {canEdit ? (
              <Button asChild size="sm" variant="neon" className="ml-auto">
                <Link to="/escrever" search={{ id: article.id }}>
                  <PenLine /> {t("common.edit")}
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:px-8">
        <article className="min-w-0 space-y-10">
          {!isPublic ? (
            <div role="status" className="flex items-start gap-3 rounded-xl border border-sunset/50 bg-sunset/10 p-4 text-sm">
              <Eye className="mt-0.5 size-4 shrink-0 text-sunset" aria-hidden="true" />
              <div>
                <p>{t("art.preview")}</p>
                {article.status === "rejected" && article.rejection_reason ? (
                  <p className="mt-1 text-muted-foreground">
                    {t("art.rejectedReason")}: {article.rejection_reason}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border bg-card p-4">
            <ReliabilityBadge value={article.reliability} withDescription />
          </div>

          {revealed ? (
            <RichContent doc={article.content} />
          ) : (
            <div className="flex flex-col items-center gap-4 rounded-xl border border-destructive/50 bg-destructive/10 px-6 py-14 text-center">
              <TriangleAlert className="size-8 text-sunset" aria-hidden="true" />
              <h2 className="text-xl font-semibold">{t("art.spoilerTitle")}</h2>
              <p className="text-muted-foreground">{t("art.spoilerText")}</p>
              <Button variant="hero" onClick={() => setRevealed(true)}>
                {t("art.spoilerShow")}
              </Button>
            </div>
          )}

          {images.length ? (
            <section aria-labelledby="galeria">
              <SectionHeading id="galeria" title={t("art.gallery")} />
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {images.map((img) => (
                  <li key={img.id}>
                    <button onClick={() => setZoom({ url: img.url, caption: img.caption })} className="group block w-full overflow-hidden rounded-lg border" aria-label={img.caption || t("art.gallery")}>
                      <img src={imageSrc(img.url) ?? img.url} alt={img.caption} loading="lazy" decoding="async" className="aspect-video w-full object-cover transition duration-300 group-hover:scale-105" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {sources.length ? (
            <section aria-labelledby="fontes">
              <SectionHeading id="fontes" title={t("art.sources")} />
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground marker:text-primary">
                {sources.map((s, i) => {
                  const href = /^https?:\/\//i.test(s) ? safeUrl(s) : null;
                  return (
                    <li key={i} className="break-words">
                      {href ? (
                        <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-neon-blue underline underline-offset-2">
                          {s}
                        </a>
                      ) : (
                        s
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}

          <div className="border-y py-5">
            <ArticleActions articleId={article.id} title={article.title} likes={article.likes_count} favorites={article.favorites_count} disabled={!isPublic} />
          </div>

          <Comments articleId={article.id} enabled={isPublic} />
        </article>

        <aside className="order-first lg:order-none">
          {headings.length ? (
            <nav aria-label={t("art.toc")} className="rounded-xl border bg-card p-5 lg:sticky lg:top-24">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("art.toc")}</h2>
              <ol className="space-y-2 text-sm">
                {headings.map((h) => (
                  <li key={h.id} className={h.level === 3 ? "pl-4" : ""}>
                    <a
                      href={`#${h.id}`}
                      onClick={() => setRevealed(true)}
                      className="block border-l-2 border-transparent pl-3 text-muted-foreground transition hover:border-primary hover:text-foreground"
                    >
                      {h.text}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
        </aside>
      </div>

      {related.length ? (
        <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8" aria-labelledby="relacionados">
          <SectionHeading id="relacionados" title={t("art.related")} />
          <ArticleGrid articles={related} />
        </section>
      ) : null}

      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)}>
        <DialogContent className="max-w-5xl p-2">
          <DialogTitle className="sr-only">{zoom?.caption || t("art.gallery")}</DialogTitle>
          {zoom ? <img src={imageSrc(zoom.url) ?? zoom.url} alt={zoom.caption} className="max-h-[80vh] w-full rounded-md object-contain" /> : null}
          {zoom?.caption ? <p className="px-2 pb-2 text-sm text-muted-foreground">{zoom.caption}</p> : null}
        </DialogContent>
      </Dialog>
    </main>
  );
}
