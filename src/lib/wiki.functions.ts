import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { cleanSearchTerm } from "./format";
import { getPublicClient } from "./supabase-public";
import { CARD_SELECT, FULL_SELECT } from "./wiki-select";
import type { ArticleCardData, ArticleFull, Category } from "./wiki-select";

// Public, read-only data for visitors and search engines. Row-level rules only expose published articles here.

const cards = (rows: unknown) => (rows ?? []) as unknown as ArticleCardData[];

function fail(error: { message: string } | null) {
  if (error) {
    console.error("[wiki]", error.message);
    throw new Error("Não foi possível carregar os dados.");
  }
}

export const getCategories = createServerFn({ method: "GET" }).handler(async () => {
  const sb = getPublicClient();
  const [cats, counts] = await Promise.all([
    sb.from("categories").select("*").order("sort_order"),
    sb.from("articles").select("category_id").eq("status", "published").limit(2000),
  ]);
  fail(cats.error);
  const tally = new Map<string, number>();
  for (const r of counts.data ?? []) tally.set(r.category_id, (tally.get(r.category_id) ?? 0) + 1);
  return ((cats.data ?? []) as Category[]).map((c) => ({ ...c, article_count: tally.get(c.id) ?? 0 }));
});

export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const sb = getPublicClient();
  const base = () => sb.from("articles").select(CARD_SELECT).eq("status", "published");
  const catId = async (slug: string) =>
    (await sb.from("categories").select("id").eq("slug", slug).maybeSingle()).data?.id ?? null;
  const [triviaId, newsId] = await Promise.all([catId("curiosidades"), catId("noticias")]);
  const none = "00000000-0000-0000-0000-000000000000";
  const [featured, trivia, news, community] = await Promise.all([
    base().eq("is_featured", true).order("published_at", { ascending: false }).limit(6),
    base().eq("category_id", triviaId ?? none).order("published_at", { ascending: false }).limit(4),
    base().eq("category_id", newsId ?? none).order("published_at", { ascending: false }).limit(4),
    base().not("author_id", "is", null).order("published_at", { ascending: false }).limit(6),
  ]);
  fail(featured.error);
  return {
    featured: cards(featured.data),
    trivia: cards(trivia.data),
    news: cards(news.data),
    community: cards(community.data),
  };
});

export const getCategoryPage = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    const sb = getPublicClient();
    const cat = await sb.from("categories").select("*").eq("slug", data.slug).maybeSingle();
    fail(cat.error);
    if (!cat.data) return null;
    const arts = await sb
      .from("articles")
      .select(CARD_SELECT)
      .eq("status", "published")
      .eq("category_id", cat.data.id)
      .order("published_at", { ascending: false })
      .limit(200);
    fail(arts.error);
    return { category: cat.data as Category, articles: cards(arts.data) };
  });

export const getArticle = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(120) }))
  .handler(async ({ data }) => {
    const sb = getPublicClient();
    const art = await sb.from("articles").select(FULL_SELECT).eq("slug", data.slug).eq("status", "published").maybeSingle();
    fail(art.error);
    if (!art.data) return null;
    const article = art.data as unknown as ArticleFull;
    const related = await sb
      .from("articles")
      .select(CARD_SELECT)
      .eq("status", "published")
      .eq("category_id", article.category_id)
      .neq("id", article.id)
      .order("published_at", { ascending: false })
      .limit(3);
    return { article, related: cards(related.data) };
  });

export const searchArticles = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({ q: z.string().max(100), category: z.string().max(80).optional(), limit: z.number().int().min(1).max(50).optional() }),
  )
  .handler(async ({ data }) => {
    const term = cleanSearchTerm(data.q);
    if (term.length < 2) return [] as ArticleCardData[];
    const sb = getPublicClient();
    let query = sb
      .from("articles")
      .select(CARD_SELECT)
      .eq("status", "published")
      .or(`title.ilike.%${term}%,summary.ilike.%${term}%,search_text.ilike.%${term}%`);
    if (data.category) {
      const cat = await sb.from("categories").select("id").eq("slug", data.category).maybeSingle();
      if (!cat.data) return [] as ArticleCardData[];
      query = query.eq("category_id", cat.data.id);
    }
    const res = await query.order("published_at", { ascending: false }).limit(data.limit ?? 30);
    fail(res.error);
    const lower = term.toLowerCase();
    // Title matches first: they are what people usually look for.
    return cards(res.data).sort(
      (a, b) => Number(b.title.toLowerCase().includes(lower)) - Number(a.title.toLowerCase().includes(lower)),
    );
  });

export const getCommunity = createServerFn({ method: "GET" }).handler(async () => {
  const sb = getPublicClient();
  const base = () => sb.from("articles").select(CARD_SELECT).eq("status", "published");
  const [popular, recent, favorited, comments, authored] = await Promise.all([
    base().order("likes_count", { ascending: false }).order("published_at", { ascending: false }).limit(4),
    base().order("published_at", { ascending: false }).limit(6),
    base().order("favorites_count", { ascending: false }).order("published_at", { ascending: false }).limit(4),
    sb
      .from("comments")
      .select("id, content, created_at, author:profiles(username, display_name, avatar_url), article:articles(slug, title)")
      .order("created_at", { ascending: false })
      .limit(6),
    sb
      .from("articles")
      .select("author:profiles(username, display_name, avatar_url)")
      .eq("status", "published")
      .not("author_id", "is", null)
      .limit(1000),
  ]);
  fail(recent.error);
  type A = { username: string; display_name: string | null; avatar_url: string | null };
  const tally = new Map<string, { author: A; count: number }>();
  for (const row of (authored.data ?? []) as unknown as { author: A | null }[]) {
    if (!row.author) continue;
    const cur = tally.get(row.author.username);
    if (cur) cur.count += 1;
    else tally.set(row.author.username, { author: row.author, count: 1 });
  }
  return {
    popular: cards(popular.data),
    recent: cards(recent.data),
    favorited: cards(favorited.data),
    comments: (comments.data ?? []) as unknown as {
      id: string;
      content: string;
      created_at: string;
      author: A | null;
      article: { slug: string; title: string } | null;
    }[],
    authors: [...tally.values()].sort((a, b) => b.count - a.count).slice(0, 8),
  };
});

export const getProfile = createServerFn({ method: "GET" })
  .inputValidator(z.object({ username: z.string().min(1).max(40) }))
  .handler(async ({ data }) => {
    const sb = getPublicClient();
    const prof = await sb
      .from("profiles")
      .select("id, username, display_name, avatar_url, bio, created_at")
      .eq("username", data.username.toLowerCase())
      .maybeSingle();
    fail(prof.error);
    if (!prof.data) return null;
    const arts = await sb
      .from("articles")
      .select(CARD_SELECT)
      .eq("status", "published")
      .eq("author_id", prof.data.id)
      .order("published_at", { ascending: false })
      .limit(100);
    return { profile: prof.data, articles: cards(arts.data) };
  });
