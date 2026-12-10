// Column lists shared by the public server reads and the signed-in browser reads.
export const CARD_SELECT =
  "id, slug, title, summary, cover_url, status, reliability, has_spoiler, is_featured, published_at, created_at, likes_count, favorites_count, comments_count, category:categories(slug, name_pt, name_en, image_url), author:profiles(username, display_name, avatar_url)" as const;

export const FULL_SELECT =
  "id, slug, title, summary, content, cover_url, status, reliability, has_spoiler, is_featured, sources, rejection_reason, published_at, created_at, updated_at, likes_count, favorites_count, comments_count, author_id, category_id, category:categories(slug, name_pt, name_en, image_url), author:profiles(username, display_name, avatar_url, bio), images:article_images(id, url, caption, sort_order)" as const;

export type Reliability = "official" | "unconfirmed" | "theory";
export type ArticleStatus = "draft" | "pending" | "published" | "rejected";

export type CategoryRef = { slug: string; name_pt: string; name_en: string; image_url: string | null };
export type AuthorRef = { username: string; display_name: string | null; avatar_url: string | null };

export type ArticleCardData = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  cover_url: string | null;
  status: ArticleStatus;
  reliability: Reliability;
  has_spoiler: boolean;
  is_featured: boolean;
  published_at: string | null;
  created_at: string;
  likes_count: number;
  favorites_count: number;
  comments_count: number;
  category: CategoryRef | null;
  author: AuthorRef | null;
};

type RichAttrs = Record<string, string | number | boolean | null>;
export type RichNode = {
  type: string;
  attrs?: RichAttrs;
  content?: RichNode[];
  text?: string;
  marks?: { type: string; attrs?: RichAttrs }[];
};

export type ArticleFull = Omit<ArticleCardData, "author"> & {
  content: RichNode;
  sources: string;
  rejection_reason: string | null;
  updated_at: string;
  author_id: string | null;
  category_id: string;
  author: (AuthorRef & { bio: string }) | null;
  images: { id: string; url: string; caption: string; sort_order: number }[];
};

export type Category = {
  id: string;
  slug: string;
  name_pt: string;
  name_en: string;
  description_pt: string;
  description_en: string;
  image_url: string | null;
  sort_order: number;
};
