export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Only http(s) links and same-site paths are ever rendered from user content. */
export function safeUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith("/") && !v.startsWith("//")) return v;
  return null;
}

const LOCAL_SITE_IMAGES: Record<string, string> = {
  "gta-wiki-compare.jpg": "/images/gta-wiki-compare.png",
  "gta-wiki-gear.jpg": "/images/gta-wiki-gear.png",
  "gta-wiki-hero.jpg": "/images/gta-wiki-hero.png",
  "gta-wiki-map.jpg": "/images/gta-wiki-map.png",
  "gta-wiki-missions.jpg": "/images/gta-wiki-missions.png",
  "gta-wiki-news.jpg": "/images/gta-wiki-news.png",
  "gta-wiki-secrets.jpg": "/images/gta-wiki-secrets.png",
  "gta-wiki-story.jpg": "/images/gta-wiki-story.png",
  "gta-wiki-theories.jpg": "/images/gta-wiki-theories.png",
  "gta-wiki-trivia.jpg": "/images/gta-wiki-trivia.png",
  "gta-wiki-vehicles.jpg": "/images/gta-wiki-vehicles.png",
  "gta-wiki-wildlife.jpg": "/images/gta-wiki-wildlife.png",
};

/** Uses bundled copies for the site's seeded illustrations while preserving uploaded/user image URLs. */
export function imageSrc(value: unknown): string | null {
  const url = safeUrl(value);
  if (!url) return null;
  const path = url.split(/[?#]/, 1)[0] ?? url;
  const filename = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  return LOCAL_SITE_IMAGES[filename] ?? url;
}

/** Strips characters that would break a PostgREST `or` filter or act as LIKE wildcards. */
export function cleanSearchTerm(q: string): string {
  return q.replace(/[%_,()\\*"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

export function formatDate(value: string | null | undefined, lang: "pt" | "en"): string {
  if (!value) return "";
  return new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export const MEDIA_PREFIX = "/api/public/media/";
