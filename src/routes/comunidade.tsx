import { createFileRoute, Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { ArticleGrid, EmptyState, PageShell, PageTitle, SectionHeading, UserAvatar } from "@/components/wiki";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { getCommunity } from "@/lib/wiki.functions";

export const Route = createFileRoute("/comunidade")({
  loader: () => getCommunity(),
  head: () => ({
    meta: [
      { title: "Comunidade — GTA VI WIKI" },
      { name: "description", content: "Artigos mais populares, autores em destaque, comentários recentes e conteúdos mais favoritados da comunidade GTA VI WIKI." },
      { property: "og:title", content: "Comunidade — GTA VI WIKI" },
      { property: "og:description", content: "O que os fãs de GTA VI estão lendo, escrevendo e comentando." },
    ],
  }),
  component: CommunityPage,
});

function CommunityPage() {
  const data = Route.useLoaderData();
  const { t, lang } = useI18n();
  return (
    <PageShell className="space-y-16">
      <PageTitle
        title={t("comm.title")}
        subtitle={t("comm.subtitle")}
        action={
          <Button asChild variant="hero">
            <Link to="/escrever">{t("nav.write")}</Link>
          </Button>
        }
      />

      <section>
        <SectionHeading title={t("comm.popular")} />
        <ArticleGrid articles={data.popular} cols={4} />
      </section>

      <div className="grid gap-12 lg:grid-cols-[2fr_1fr]">
        <section>
          <SectionHeading title={t("comm.recent")} />
          <ArticleGrid articles={data.recent} cols={2} />
        </section>
        <div className="space-y-12">
          <section>
            <SectionHeading title={t("comm.authors")} />
            {data.authors.length ? (
              <ul className="grid gap-2">
                {data.authors.map(({ author, count }) => (
                  <li key={author.username}>
                    <Link to="/perfil/$username" params={{ username: author.username }} className="flex items-center gap-3 rounded-xl border bg-card p-3 transition hover:border-primary/60">
                      <UserAvatar user={author} className="size-10" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{author.display_name || author.username}</span>
                        <span className="text-xs text-muted-foreground">@{author.username}</span>
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {count} {count === 1 ? t("common.article") : t("common.articles")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState text={t("comm.noAuthors")} />
            )}
          </section>
          <section>
            <SectionHeading title={t("comm.comments")} />
            {data.comments.length ? (
              <ul className="grid gap-3">
                {data.comments.map((c) => (
                  <li key={c.id} className="rounded-xl border bg-card p-4 text-sm">
                    <p className="line-clamp-3">“{c.content}”</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {c.author?.display_name || c.author?.username} · {formatDate(c.created_at, lang)}
                      {c.article ? (
                        <>
                          {" "}
                          {t("comm.on")}{" "}
                          <Link to="/artigo/$slug" params={{ slug: c.article.slug }} className="text-primary hover:underline">
                            {c.article.title}
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState text={t("comm.noComments")} />
            )}
          </section>
        </div>
      </div>

      <section>
        <SectionHeading title={t("comm.favorited")} />
        <ArticleGrid articles={data.favorited} cols={4} />
      </section>
    </PageShell>
  );
}
