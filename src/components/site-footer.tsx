import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { Logo } from "@/components/site-header";
import { pick, useI18n } from "@/lib/i18n";
import { categoriesQuery } from "@/lib/wiki-queries";

export function SiteFooter() {
  const { t, lang } = useI18n();
  const cats = useQuery(categoriesQuery);
  const link = "text-sm text-muted-foreground transition hover:text-foreground";
  return (
    <footer className="mt-16 border-t bg-surface/60">
      <div className="hairline-sunset opacity-70" />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.3fr_2fr_1fr] lg:px-8">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">{t("footer.about")}</p>
          <p className="max-w-sm text-xs text-muted-foreground">{t("footer.langNote")}</p>
        </div>
        <nav aria-label={t("nav.categories")}>
          <h2 className="mb-3 text-sm font-semibold">{t("nav.categories")}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {(cats.data ?? []).map((c) => (
              <li key={c.id}>
                <Link to="/categoria/$slug" params={{ slug: c.slug }} className={link}>
                  {pick(lang, c.name_pt, c.name_en)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t("footer.explore")}>
          <h2 className="mb-3 text-sm font-semibold">{t("footer.explore")}</h2>
          <ul className="grid gap-2">
            <li><Link to="/" className={link}>{t("nav.home")}</Link></li>
            <li><Link to="/categorias" className={link}>{t("nav.categories")}</Link></li>
            <li><Link to="/comunidade" className={link}>{t("nav.community")}</Link></li>
            <li><Link to="/busca" className={link}>{t("search.title")}</Link></li>
            <li><Link to="/escrever" className={link}>{t("nav.write")}</Link></li>
            <li><Link to="/auth" className={link}>{t("nav.login")}</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-6 text-xs leading-relaxed text-muted-foreground sm:px-6 lg:px-8">
          © {new Date().getUTCFullYear()} GTA VI WIKI. {t("footer.disclaimer")}
        </p>
      </div>
    </footer>
  );
}
