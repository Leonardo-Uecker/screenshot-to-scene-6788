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
