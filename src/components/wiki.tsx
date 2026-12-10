import { Link } from "@tanstack/react-router";
import { BadgeCheck, CircleHelp, Heart, Lightbulb, MessageCircle, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { formatDate, imageSrc } from "@/lib/format";
import { pick, useI18n, type TKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { ArticleCardData, ArticleStatus, AuthorRef, Reliability } from "@/lib/wiki-select";

const REL: Record<Reliability, { key: TKey; desc: TKey; cls: string; Icon: typeof BadgeCheck }> = {
  official: { key: "rel.official", desc: "rel.officialDesc", cls: "border-success/50 bg-success/15 text-success", Icon: BadgeCheck },
  unconfirmed: { key: "rel.unconfirmed", desc: "rel.unconfirmedDesc", cls: "border-sunset/50 bg-sunset/15 text-sunset", Icon: CircleHelp },
  theory: { key: "rel.theory", desc: "rel.theoryDesc", cls: "border-neon-purple/60 bg-neon-purple/20 text-foreground", Icon: Lightbulb },
};

export function ReliabilityBadge({ value, withDescription }: { value: Reliability; withDescription?: boolean }) {
  const { t } = useI18n();
  const r = REL[value];
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold backdrop-blur", r.cls)}>
        <r.Icon className="size-3.5" aria-hidden="true" />
        {t(r.key)}
      </span>
      {withDescription ? <span className="text-sm text-muted-foreground">{t(r.desc)}</span> : null}
    </span>
  );
}

const STATUS_CLS: Record<ArticleStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  pending: "bg-sunset/20 text-sunset",
  published: "bg-success/20 text-success",
  rejected: "bg-destructive/25 text-foreground",
};

export function StatusBadge({ status }: { status: ArticleStatus }) {
  const { t } = useI18n();
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_CLS[status])}>{t(`status.${status}`)}</span>;
}

export function SpoilerBadge() {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-destructive/60 bg-destructive/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur">
      <TriangleAlert className="size-3.5" aria-hidden="true" />
      {t("art.spoilerBadge")}
    </span>
  );
}

export function UserAvatar({ user, className }: { user: Pick<AuthorRef, "username" | "avatar_url"> | null; className?: string }) {
  const letter = (user?.username ?? "G").charAt(0).toUpperCase();
  return (
    <span className={cn("inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-sunset text-sm font-bold text-primary-foreground", className)}>
      {user?.avatar_url ? <img src={user.avatar_url} alt="" loading="lazy" className="size-full object-cover" /> : letter}
    </span>
  );
}

export function AuthorName({ author }: { author: AuthorRef | null }) {
  const { t } = useI18n();
  if (!author) return <span>{t("common.team")}</span>;
  return (
    <Link to="/perfil/$username" params={{ username: author.username }} className="font-medium text-foreground hover:text-primary">
      {author.display_name || author.username}
    </Link>
  );
}

export function ArticleCard({ article, showStatus }: { article: ArticleCardData; showStatus?: boolean }) {
  const { lang } = useI18n();
  const image = imageSrc(article.cover_url ?? article.category?.image_url ?? null);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-card transition duration-300 hover:-translate-y-1 hover:border-primary/50">
      <Link to="/artigo/$slug" params={{ slug: article.slug }} className="relative block aspect-video overflow-hidden bg-muted" aria-label={article.title}>
        {image ? (
          <img src={image} alt="" loading="lazy" decoding="async" className="size-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="size-full bg-gradient-sunset opacity-60" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/2 scrim-bottom" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <ReliabilityBadge value={article.reliability} />
          {article.has_spoiler ? <SpoilerBadge /> : null}
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {article.category ? (
            <Link to="/categoria/$slug" params={{ slug: article.category.slug }} className="font-semibold uppercase tracking-wider text-primary hover:underline">
              {pick(lang, article.category.name_pt, article.category.name_en)}
            </Link>
          ) : null}
          {showStatus ? <StatusBadge status={article.status} /> : null}
        </div>
        <h3 className="text-base font-semibold leading-snug">
          <Link to="/artigo/$slug" params={{ slug: article.slug }} className="hover:text-primary">
            {article.title}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{article.summary}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3 text-xs text-muted-foreground">
          <span className="flex min-w-0 items-center gap-2">
            <UserAvatar user={article.author} className="size-6 text-xs" />
            <span className="truncate">
              <AuthorName author={article.author} />
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <time dateTime={article.published_at ?? article.created_at}>{formatDate(article.published_at ?? article.created_at, lang)}</time>
            <span className="flex items-center gap-1" aria-label="likes">
              <Heart className="size-3.5" aria-hidden="true" />
              {article.likes_count}
            </span>
            <span className="flex items-center gap-1" aria-label="comments">
              <MessageCircle className="size-3.5" aria-hidden="true" />
              {article.comments_count}
            </span>
          </span>
        </div>
      </div>
    </article>
  );
}

export function ArticleGrid({ articles, showStatus, cols = 3 }: { articles: ArticleCardData[]; showStatus?: boolean; cols?: 2 | 3 | 4 }) {
  const grid = cols === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";
  return (
    <div className={cn("grid grid-cols-1 gap-5", grid)}>
      {articles.map((a) => (
        <ArticleCard key={a.id} article={a} {...(showStatus ? { showStatus } : {})} />
      ))}
    </div>
  );
}

export function SectionHeading({ title, action, id }: { title: string; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4" id={id}>
      <div>
        <h2 className="text-xl font-semibold sm:text-2xl">{title}</h2>
        <div className="mt-2 w-16 rounded-full hairline-sunset" />
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed bg-card/40 px-6 py-12 text-center text-muted-foreground">
      <p>{text}</p>
      {action}
    </div>
  );
}

export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cn("mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8", className)}>{children}</main>;
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-2 text-muted-foreground">{subtitle}</p> : null}
        <div className="mt-4 w-24 rounded-full hairline-sunset" />
      </div>
      {action}
    </header>
  );
}

export function LoadingBlock() {
  const { t } = useI18n();
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-muted-foreground">
      <span className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      {t("common.loading")}
    </div>
  );
}

export function ErrorBlock({ onRetry }: { onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-10 text-center">
      <p>{t("common.error")}</p>
      {onRetry ? (
        <button onClick={onRetry} className="rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent">
          {t("common.retry")}
        </button>
      ) : null}
    </div>
  );
}
