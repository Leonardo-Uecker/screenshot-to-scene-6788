import { queryOptions } from "@tanstack/react-query";

import { getArticle, getCategories, getCategoryPage, getCommunity, getHome, getProfile, searchArticles } from "./wiki.functions";

const STALE = 60_000;

export const categoriesQuery = queryOptions({ queryKey: ["categories"], queryFn: () => getCategories(), staleTime: STALE });
export const homeQuery = queryOptions({ queryKey: ["home"], queryFn: () => getHome(), staleTime: STALE });
export const communityQuery = queryOptions({ queryKey: ["community"], queryFn: () => getCommunity(), staleTime: STALE });
export const categoryPageQuery = (slug: string) =>
  queryOptions({ queryKey: ["category", slug], queryFn: () => getCategoryPage({ data: { slug } }), staleTime: STALE });
export const articleQuery = (slug: string) =>
  queryOptions({ queryKey: ["article", slug], queryFn: () => getArticle({ data: { slug } }), staleTime: STALE });
export const profileQuery = (username: string) =>
  queryOptions({ queryKey: ["profile", username], queryFn: () => getProfile({ data: { username } }), staleTime: STALE });
export const searchQuery = (q: string, category?: string, limit?: number) =>
  queryOptions({
    queryKey: ["search", q, category ?? "", limit ?? 30],
    queryFn: () =>
      searchArticles({ data: { q, ...(category ? { category } : {}), ...(limit ? { limit } : {}) } }),
    staleTime: STALE,
  });
