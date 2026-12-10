import { createFileRoute, Link } from "@tanstack/react-router";

import { PageShell, PageTitle } from "@/components/wiki";
import { imageSrc } from "@/lib/format";
import { pick, useI18n } from "@/lib/i18n";
import { getCategories } from "@/lib/wiki.functions";

export const Route = createFileRoute("/categorias")({
  loader: () => getCategories(),
  head: () => ({
    meta: [
      { title: "Categorias — GTA VI WIKI" },
      { name: "description", content: "Todas as categorias da enciclopédia de GTA VI: história, mapa, veículos, armas, animais, missões, segredos, teorias, comparações, notícias e curiosidades." },
      { property: "og:title", content: "Categorias — GTA VI WIKI" },
      { property: "og:description", content: "Navegue pela enciclopédia de GTA VI por assunto." },
    ],
  }),
  component: CategoriesPage,
});

function CategoriesPage() {
  const categories = Route.useLoaderData();
  const { t, lang } = useI18n();
  return (
    <PageShell>
      <PageTitle title={t("cat.allTitle")} subtitle={t("cat.allSubtitle")} />
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => (
          <li key={c.id}>
            <Link
              to="/categoria/$slug"
              params={{ slug: c.slug }}
              className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-card transition duration-300 hover:-translate-y-1 hover:border-primary/60"
            >
              <span className="relative block aspect-[16/8] overflow-hidden bg-muted">
                {imageSrc(c.image_url) ? <img src={imageSrc(c.image_url)!} alt="" loading="lazy" decoding="async" className="size-full object-cover transition duration-500 group-hover:scale-105" /> : null}
                <span className="absolute inset-x-0 bottom-0 h-2/3 scrim-bottom" />
              </span>
              <span className="flex flex-1 flex-col gap-1 p-5">
                <span className="text-lg font-semibold group-hover:text-primary">{pick(lang, c.name_pt, c.name_en)}</span>
                <span className="text-sm text-muted-foreground">{pick(lang, c.description_pt, c.description_en)}</span>
                <span className="mt-auto pt-3 text-xs font-semibold uppercase tracking-wider text-primary">
                  {c.article_count} {c.article_count === 1 ? t("common.article") : t("common.articles")}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
