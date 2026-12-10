import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";

import heroImage from "@/assets/hero.jpg.asset.json";
import { SearchBox } from "@/components/search-box";
import { Button } from "@/components/ui/button";
import { ArticleGrid, EmptyState, SectionHeading } from "@/components/wiki";
import { imageSrc } from "@/lib/format";
import { pick, useI18n } from "@/lib/i18n";
import { getCategories, getHome } from "@/lib/wiki.functions";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [home, categories] = await Promise.all([getHome(), getCategories()]);
    return { home, categories };
  },
  head: () => ({
    meta: [
      { title: "GTA VI WIKI — Tudo sobre o universo de Grand Theft Auto VI" },
      { name: "description", content: "Enciclopédia de fãs de GTA VI: Lucia e Jason, Vice City, o estado de Leonida, veículos, animais, curiosidades e teorias, com fatos e especulações bem separados." },
      { property: "og:title", content: "GTA VI WIKI — Tudo sobre o universo de Grand Theft Auto VI" },
      { property: "og:description", content: "Enciclopédia colaborativa de fãs sobre Grand Theft Auto VI." },
    ],
  }),
  component: Index,
});

function SeeAll({ slug }: { slug: string }) {
  const { t } = useI18n();
  return (
    <Link to="/categoria/$slug" params={{ slug }} className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline">
      {t("home.seeAll")} <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  );
}

function Index() {
  const { home, categories } = Route.useLoaderData();
  const { t, lang } = useI18n();

  return (
    <main className="flex-1">
      <section className="relative isolate overflow-hidden">
        <img src={imageSrc(heroImage.url) ?? heroImage.url} alt="" fetchPriority="high" className="absolute inset-0 -z-10 size-full object-cover" />
        <div className="absolute inset-0 -z-10 scrim-full" />
        <div className="mx-auto flex min-h-[78vh] max-w-7xl flex-col items-center justify-center px-4 py-20 text-center sm:px-6 lg:px-8">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border bg-background/50 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest backdrop-blur">
            <Sparkles className="size-3.5 text-sunset" aria-hidden="true" /> {t("home.fanNote")}
          </p>
          <h1 className="font-display text-5xl font-extrabold leading-none sm:text-7xl lg:text-8xl">
            <span className="text-gradient-sunset">GTA VI</span> WIKI
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-foreground/85 sm:text-xl">{t("home.subtitle")}</p>
          <div className="mt-9 w-full max-w-2xl">
            <SearchBox large />
          </div>
          <Button asChild variant="hero" size="xl" className="mt-7">
            <Link to="/categorias">
              {t("home.explore")} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-20 px-4 py-16 sm:px-6 lg:px-8">
        <section aria-labelledby="destaques">
          <SectionHeading id="destaques" title={t("home.featured")} />
          {home.featured.length ? <ArticleGrid articles={home.featured} /> : <EmptyState text={t("common.empty")} />}
        </section>

        <section aria-labelledby="categorias">
          <SectionHeading
            id="categorias"
            title={t("home.categories")}
            action={
              <Link to="/categorias" className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline">
                {t("home.seeAll")} <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            }
          />
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((c) => (
              <li key={c.id}>
                <Link
                  to="/categoria/$slug"
                  params={{ slug: c.slug }}
                  className="group relative flex h-36 items-end overflow-hidden rounded-xl border p-4 transition duration-300 hover:-translate-y-1 hover:border-primary/60"
                >
                  {imageSrc(c.image_url) ? <img src={imageSrc(c.image_url)!} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-110" /> : null}
                  <span className="absolute inset-0 scrim-full" />
                  <span className="relative">
                    <span className="block font-semibold leading-tight">{pick(lang, c.name_pt, c.name_en)}</span>
                    <span className="text-xs text-foreground/70">
                      {c.article_count} {c.article_count === 1 ? t("common.article") : t("common.articles")}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="curiosidades">
          <SectionHeading id="curiosidades" title={t("home.trivia")} action={<SeeAll slug="curiosidades" />} />
          {home.trivia.length ? <ArticleGrid articles={home.trivia} cols={4} /> : <EmptyState text={t("cat.empty")} />}
        </section>

        <section aria-labelledby="noticias">
          <SectionHeading id="noticias" title={t("home.news")} action={<SeeAll slug="noticias" />} />
          {home.news.length ? <ArticleGrid articles={home.news} cols={4} /> : <EmptyState text={t("cat.empty")} />}
        </section>

        <section aria-labelledby="comunidade">
          <SectionHeading
            id="comunidade"
            title={t("home.community")}
            action={
              <Link to="/comunidade" className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline">
                {t("nav.community")} <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            }
          />
          {home.community.length ? (
            <ArticleGrid articles={home.community} />
          ) : (
            <EmptyState
              text={t("home.communityEmpty")}
              action={
                <Button asChild variant="neon">
                  <Link to="/escrever">{t("nav.write")}</Link>
                </Button>
              }
            />
          )}
        </section>
      </div>
    </main>
  );
}
