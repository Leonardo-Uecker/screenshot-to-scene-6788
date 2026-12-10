import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { pick, useI18n } from "@/lib/i18n";
import { imageSrc } from "@/lib/format";
import { cn } from "@/lib/utils";
import { searchQuery } from "@/lib/wiki-queries";

export function SearchBox({ large, onNavigate, className }: { large?: boolean; onNavigate?: () => void; className?: string }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setTerm(value.trim()), 250);
    return () => window.clearTimeout(id);
  }, [value]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const suggestions = useQuery({ ...searchQuery(term, undefined, 6), enabled: term.length >= 2 });
  const show = open && term.length >= 2;

  const go = () => {
    const q = value.trim();
    if (!q) return;
    setOpen(false);
    onNavigate?.();
    navigate({ to: "/busca", search: { q } });
  };

  return (
    <div ref={boxRef} className={cn("relative w-full", className)}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
        className={cn(
          "flex items-center gap-2 rounded-full border bg-background/70 backdrop-blur transition focus-within:border-primary focus-within:shadow-glow",
          large ? "h-14 pl-5 pr-2" : "h-10 pl-4 pr-1",
        )}
      >
        <Search className={cn("shrink-0 text-muted-foreground", large ? "size-5" : "size-4")} aria-hidden="true" />
        <input
          type="search"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.button")}
          autoComplete="off"
          className={cn("min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden", large ? "text-base" : "text-sm")}
        />
        {large ? (
          <button type="submit" className="h-10 rounded-full bg-gradient-sunset px-5 text-sm font-semibold text-primary-foreground transition hover:scale-[1.03]">
            {t("search.button")}
          </button>
        ) : null}
      </form>

      {show ? (
        <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-xl border bg-popover text-left shadow-card">
          {suggestions.isLoading ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : suggestions.isError ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">{t("common.error")}</p>
          ) : (suggestions.data ?? []).length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">{t("search.noResults")}</p>
          ) : (
            <ul>
              {(suggestions.data ?? []).map((a) => (
                <li key={a.id}>
                  <Link
                    to="/artigo/$slug"
                    params={{ slug: a.slug }}
                    onClick={() => {
                      setOpen(false);
                      onNavigate?.();
                    }}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent"
                  >
                    <img src={imageSrc(a.cover_url ?? a.category?.image_url) ?? ""} alt="" loading="lazy" className="h-10 w-16 shrink-0 rounded-md bg-muted object-cover" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{a.title}</span>
                      {a.category ? <span className="block truncate text-xs text-muted-foreground">{pick(lang, a.category.name_pt, a.category.name_en)}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
              <li className="border-t">
                <button type="button" onClick={go} className="w-full px-4 py-2.5 text-left text-sm font-medium text-primary hover:bg-accent">
                  {t("search.seeAll")}
                </button>
              </li>
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
