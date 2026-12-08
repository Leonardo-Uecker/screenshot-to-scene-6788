import { createFileRoute, Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { ArticleGrid, EmptyState, PageShell, SectionHeading, UserAvatar } from "@/components/wiki";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { getProfile } from "@/lib/wiki.functions";

export const Route = createFileRoute("/perfil/$username")({
  loader: ({ params }) => getProfile({ data: { username: params.username } }),
  head: ({ loaderData, params }) => {
    const name = loaderData?.profile.display_name || loaderData?.profile.username || params.username;
    const title = `${name} — GTA VI WIKI`;
    const description = loaderData?.profile.bio || `Perfil de ${name} na GTA VI WIKI.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "profile" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: ProfilePage,
});

function ProfilePage() {
  const data = Route.useLoaderData();
  const { t, lang } = useI18n();
  const { user } = useAuth();

  if (!data) {
    return (
      <PageShell>
        <EmptyState text={t("profile.notFound")} />
      </PageShell>
    );
  }
  const { profile, articles } = data;
  return (
    <PageShell>
      <header className="mb-12 flex flex-col items-start gap-6 rounded-2xl border bg-card p-6 shadow-card sm:flex-row sm:items-center sm:p-8">
        <UserAvatar user={profile} className="size-24 text-3xl" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold sm:text-3xl">{profile.display_name || profile.username}</h1>
          <p className="text-sm text-muted-foreground">
            @{profile.username} · {t("profile.memberSince")} {formatDate(profile.created_at, lang)}
          </p>
          {profile.bio ? <p className="mt-3 max-w-2xl whitespace-pre-line text-foreground/85">{profile.bio}</p> : null}
        </div>
        {user?.id === profile.id ? (
          <Button asChild variant="neon">
            <Link to="/conta">{t("profile.edit")}</Link>
          </Button>
        ) : null}
      </header>
      <SectionHeading title={`${t("profile.published")} (${articles.length})`} />
      {articles.length ? <ArticleGrid articles={articles} /> : <EmptyState text={t("profile.noArticles")} />}
    </PageShell>
  );
}
