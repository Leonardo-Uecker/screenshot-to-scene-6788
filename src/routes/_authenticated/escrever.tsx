import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ImagePlus, Info, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { RichEditor } from "@/components/rich-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorBlock, LoadingBlock, PageShell, PageTitle, StatusBadge } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { pick, useI18n } from "@/lib/i18n";
import { uploadImage } from "@/lib/upload";
import { categoriesQuery } from "@/lib/wiki-queries";
import { FULL_SELECT, type ArticleFull, type ArticleStatus, type Reliability, type RichNode } from "@/lib/wiki-select";

export const Route = createFileRoute("/_authenticated/escrever")({
  validateSearch: z.object({ id: z.string().uuid().optional() }),
  head: () => ({
    meta: [
      { title: "Escrever artigo — GTA VI WIKI" },
      { name: "description", content: "Escreva e envie um artigo para a enciclopédia GTA VI WIKI." },
      { property: "og:title", content: "Escrever artigo — GTA VI WIKI" },
      { property: "og:description", content: "Contribua com a enciclopédia de GTA VI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WritePage,
});

const EMPTY_DOC: RichNode = { type: "doc", content: [{ type: "paragraph" }] };

function WritePage() {
  const { id } = Route.useSearch();
  const { userId } = Route.useRouteContext();
  const { t } = useI18n();
  const { isAdmin, ready } = useAuth();

  const existing = useQuery({
    queryKey: ["me", "edit", id],
    enabled: !!id,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("articles").select(FULL_SELECT).eq("id", id!).maybeSingle();
      if (error) throw error;
      return data as unknown as ArticleFull | null;
    },
  });

  if (id && (existing.isLoading || !ready)) {
    return (
      <PageShell>
        <LoadingBlock />
      </PageShell>
    );
  }
  if (id && existing.isError) {
    return (
      <PageShell>
        <ErrorBlock onRetry={() => void existing.refetch()} />
      </PageShell>
    );
  }
  if (id && (!existing.data || (existing.data.author_id !== userId && !isAdmin))) {
    return (
      <PageShell>
        <EmptyState text={t("editor.notAllowed")} />
      </PageShell>
    );
  }
  return <EditorForm key={id ?? "new"} article={existing.data ?? null} userId={userId} />;
}

function EditorForm({ article, userId }: { article: ArticleFull | null; userId: string }) {
  const { t, lang } = useI18n();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const categories = useQuery(categoriesQuery);

  const [title, setTitle] = useState(article?.title ?? "");
  const [summary, setSummary] = useState(article?.summary ?? "");
  const [categoryId, setCategoryId] = useState(article?.category_id ?? "");
  const [reliability, setReliability] = useState<Reliability>(article?.reliability ?? "unconfirmed");
  const [cover, setCover] = useState<string | null>(article?.cover_url ?? null);
  const [content, setContent] = useState<RichNode>(article?.content ?? EMPTY_DOC);
  const [gallery, setGallery] = useState<string[]>(() => [...(article?.images ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((i) => i.url));
  const [sources, setSources] = useState(article?.sources ?? "");
  const [spoiler, setSpoiler] = useState(article?.has_spoiler ?? false);
  const [busy, setBusy] = useState<ArticleStatus | null>(null);
  const [uploading, setUploading] = useState<"cover" | "gallery" | null>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null, target: "cover" | "gallery") => {
    if (!files?.length) return;
    setUploading(target);
    try {
      if (target === "cover") setCover(await uploadImage(files[0]!, userId));
      else {
        const urls: string[] = [];
        for (const f of Array.from(files).slice(0, 12)) urls.push(await uploadImage(f, userId));
        setGallery((g) => [...g, ...urls].slice(0, 24));
      }
    } catch {
      toast.error(t("editor.uploadError"));
    } finally {
      setUploading(null);
      if (coverRef.current) coverRef.current.value = "";
      if (galleryRef.current) galleryRef.current.value = "";
    }
  };

  const save = async (status: "draft" | "pending" | "published") => {
    if (title.trim().length < 3) return void toast.error(t("editor.needTitle"));
    if (!categoryId) return void toast.error(t("editor.needCategory"));
    setBusy(status);
    try {
      const payload = {
        title: title.trim(),
        summary: summary.trim(),
        category_id: categoryId,
        reliability,
        cover_url: cover,
        content: content as unknown as NonNullable<Json>,
        sources: sources.trim(),
        has_spoiler: spoiler,
        status,
      };
      let articleId = article?.id;
      if (articleId) {
        const { error } = await supabase.from("articles").update(payload).eq("id", articleId);
        if (error) throw error;
      } else {
        const slug = `${slugify(title) || "artigo"}-${Math.random().toString(36).slice(2, 7)}`;
        const { data, error } = await supabase.from("articles").insert({ ...payload, slug, author_id: userId }).select("id").single();
        if (error) throw error;
        articleId = data.id;
      }
      const cleared = await supabase.from("article_images").delete().eq("article_id", articleId);
      if (cleared.error) throw cleared.error;
      if (gallery.length) {
        const { error } = await supabase.from("article_images").insert(gallery.map((url, i) => ({ article_id: articleId!, url, sort_order: i })));
        if (error) throw error;
      }
      toast.success(t(status === "draft" ? "editor.savedDraft" : status === "pending" ? "editor.submitted" : "editor.publishedNow"));
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      void navigate({ to: "/meus-artigos" });
    } catch (e) {
      console.error(e);
      toast.error(t("common.error"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <PageShell className="max-w-4xl">
      <PageTitle title={t(article ? "editor.editTitle" : "editor.newTitle")} action={article ? <StatusBadge status={article.status} /> : undefined} />

      <div className="mb-8 flex items-start gap-3 rounded-xl border border-neon-blue/40 bg-neon-blue/10 p-4 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-neon-blue" aria-hidden="true" />
        <div className="space-y-1">
          <p>{t("editor.moderationNote")}</p>
          <p className="text-muted-foreground">{t("editor.honesty")}</p>
        </div>
      </div>

      <form className="space-y-7" onSubmit={(e) => e.preventDefault()}>
        <div className="space-y-1.5">
          <Label htmlFor="title">{t("editor.title")}</Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required className="h-11 text-base" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="summary">{t("editor.summary")}</Label>
          <Textarea id="summary" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={400} rows={2} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="category">{t("editor.category")}</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger id="category">
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {(categories.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {pick(lang, c.name_pt, c.name_en)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reliability">{t("editor.reliability")}</Label>
            <Select value={reliability} onValueChange={(v) => setReliability(v as Reliability)}>
              <SelectTrigger id="reliability">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="official">{t("rel.official")}</SelectItem>
                <SelectItem value="unconfirmed">{t("rel.unconfirmed")}</SelectItem>
                <SelectItem value="theory">{t("rel.theory")}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t(`rel.${reliability}Desc`)}</p>
          </div>
        </div>

        <div className="space-y-2">
          <Label>{t("editor.cover")}</Label>
          {cover ? (
            <div className="relative overflow-hidden rounded-xl border">
              <img src={cover} alt="" className="aspect-[16/7] w-full object-cover" />
              <Button type="button" size="sm" variant="destructive" className="absolute right-3 top-3" onClick={() => setCover(null)}>
                <X /> {t("editor.remove")}
              </Button>
            </div>
          ) : null}
          <div>
            <Button type="button" variant="outline" onClick={() => coverRef.current?.click()} disabled={uploading !== null}>
              <ImagePlus /> {uploading === "cover" ? t("editor.uploading") : t("editor.upload")}
            </Button>
            <input ref={coverRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void upload(e.target.files, "cover")} />
          </div>
        </div>

        <div className="space-y-2">
          <Label>{t("editor.content")}</Label>
          <RichEditor initial={article?.content ?? EMPTY_DOC} onChange={setContent} userId={userId} />
        </div>

        <div className="space-y-2">
          <Label>{t("editor.gallery")}</Label>
          {gallery.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {gallery.map((url) => (
                <li key={url} className="relative overflow-hidden rounded-lg border">
                  <img src={url} alt="" className="aspect-video w-full object-cover" />
                  <button
                    type="button"
                    aria-label={t("editor.remove")}
                    onClick={() => setGallery((g) => g.filter((u) => u !== url))}
                    className="absolute right-1.5 top-1.5 inline-flex size-7 items-center justify-center rounded-full bg-background/80 hover:bg-destructive"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div>
            <Button type="button" variant="outline" onClick={() => galleryRef.current?.click()} disabled={uploading !== null}>
              <ImagePlus /> {uploading === "gallery" ? t("editor.uploading") : t("editor.upload")}
            </Button>
            <input ref={galleryRef} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void upload(e.target.files, "gallery")} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="sources">{t("editor.sources")}</Label>
          <Textarea id="sources" value={sources} onChange={(e) => setSources(e.target.value)} maxLength={3000} rows={4} />
          <p className="text-xs text-muted-foreground">{t("editor.sourcesHint")}</p>
        </div>

        <label className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <Switch checked={spoiler} onCheckedChange={setSpoiler} />
          <span className="text-sm font-medium">{t("editor.spoiler")}</span>
        </label>

        <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" size="lg" disabled={busy !== null} onClick={() => void save("draft")}>
            {busy === "draft" ? t("common.loading") : t("editor.saveDraft")}
          </Button>
          <Button type="button" variant={isAdmin ? "neon" : "hero"} size="lg" disabled={busy !== null} onClick={() => void save("pending")}>
            {busy === "pending" ? t("common.loading") : t("editor.submit")}
          </Button>
          {isAdmin ? (
            <Button type="button" variant="hero" size="lg" disabled={busy !== null} onClick={() => void save("published")}>
              {busy === "published" ? t("common.loading") : t("editor.publish")}
            </Button>
          ) : null}
        </div>
      </form>
    </PageShell>
  );
}
