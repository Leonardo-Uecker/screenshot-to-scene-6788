import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Eye, PenLine, Plus, Star, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorBlock, LoadingBlock, PageShell, PageTitle, ReliabilityBadge, StatusBadge, UserAvatar } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatDate, imageSrc, slugify } from "@/lib/format";
import { pick, useI18n } from "@/lib/i18n";
import { CARD_SELECT, type ArticleCardData, type ArticleStatus, type Category } from "@/lib/wiki-select";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Painel administrativo — GTA VI WIKI" },
      { name: "description", content: "Moderação de artigos, usuários, categorias, comentários e denúncias da GTA VI WIKI." },
      { property: "og:title", content: "Painel administrativo — GTA VI WIKI" },
      { property: "og:description", content: "Área restrita da GTA VI WIKI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

// The screen only hides what a role cannot use; the database rules are what actually enforce each permission.
const KEY = ["me", "admin"] as const;

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: KEY });
}

function AdminPage() {
  const { t } = useI18n();
  const { isStaff, isAdmin, ready, profile } = useAuth();

  if (!ready || !profile) {
    return (
      <PageShell>
        <LoadingBlock />
      </PageShell>
    );
  }
  if (!isStaff) {
    return (
      <PageShell>
        <EmptyState text={t("admin.restricted")} />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageTitle title={t("admin.title")} />
      <Tabs defaultValue="dashboard">
        <TabsList className="mb-6 h-auto flex-wrap justify-start">
          <TabsTrigger value="dashboard">{t("admin.dashboard")}</TabsTrigger>
          <TabsTrigger value="articles">{t("admin.articles")}</TabsTrigger>
          <TabsTrigger value="comments">{t("admin.comments")}</TabsTrigger>
          <TabsTrigger value="reports">{t("admin.reports")}</TabsTrigger>
          {isAdmin ? <TabsTrigger value="users">{t("admin.users")}</TabsTrigger> : null}
          {isAdmin ? <TabsTrigger value="categories">{t("admin.categories")}</TabsTrigger> : null}
        </TabsList>
        <TabsContent value="dashboard">
          <Dashboard />
        </TabsContent>
        <TabsContent value="articles">
          <ArticlesTab />
        </TabsContent>
        <TabsContent value="comments">
          <CommentsTab />
        </TabsContent>
        <TabsContent value="reports">
          <ReportsTab />
        </TabsContent>
        {isAdmin ? (
          <TabsContent value="users">
            <UsersTab />
          </TabsContent>
        ) : null}
        {isAdmin ? (
          <TabsContent value="categories">
            <CategoriesTab />
          </TabsContent>
        ) : null}
      </Tabs>
    </PageShell>
  );
}

function Loadable<T>({ query, children }: { query: { isLoading: boolean; isError: boolean; data: T | undefined; refetch: () => unknown }; children: (data: T) => ReactNode }) {
  if (query.isLoading) return <LoadingBlock />;
  if (query.isError || query.data === undefined) return <ErrorBlock onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}

async function countOf(table: "profiles" | "articles" | "comments" | "reports", filter?: { column: string; value: string }) {
  let q = supabase.from(table).select("id", { count: "exact", head: true });
  if (filter) q = q.eq(filter.column, filter.value);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

function Dashboard() {
  const { t } = useI18n();
  const stats = useQuery({
    queryKey: [...KEY, "stats"],
    queryFn: async () => {
      const [users, articles, pending, comments, reports] = await Promise.all([
        countOf("profiles"),
        countOf("articles"),
        countOf("articles", { column: "status", value: "pending" }),
        countOf("comments"),
        countOf("reports", { column: "status", value: "open" }),
      ]);
      return { users, articles, pending, comments, reports };
    },
  });
  return (
    <Loadable query={stats}>
      {(s) => (
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {(
            [
              [t("admin.statUsers"), s.users],
              [t("admin.statArticles"), s.articles],
              [t("admin.statPending"), s.pending],
              [t("admin.statComments"), s.comments],
              [t("admin.statReports"), s.reports],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-xl border bg-card p-5 shadow-card">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-2 font-display text-4xl font-bold text-gradient-sunset">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Loadable>
  );
}

type AdminArticle = ArticleCardData & { rejection_reason: string | null };

function ArticlesTab() {
  const { t, lang } = useI18n();
  const { isAdmin } = useAuth();
  const refresh = useRefresh();
  const [status, setStatus] = useState<ArticleStatus | "all">("pending");
  const [rejecting, setRejecting] = useState<AdminArticle | null>(null);
  const [reason, setReason] = useState("");

  const list = useQuery({
    queryKey: [...KEY, "articles", status],
    queryFn: async () => {
      let q = supabase.from("articles").select(`${CARD_SELECT}, rejection_reason`).order("updated_at", { ascending: false }).limit(200);
      if (status !== "all") q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return data as unknown as AdminArticle[];
    },
  });

  const run = async (action: PromiseLike<{ error: unknown }>) => {
    const { error } = await action;
    if (error) return void toast.error(t("common.error"));
    toast.success(t("admin.done"));
    void refresh();
  };

  return (
    <div className="space-y-5">
      <Select value={status} onValueChange={(v) => setStatus(v as ArticleStatus | "all")}>
        <SelectTrigger className="w-64" aria-label={t("admin.allStatuses")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="pending">{t("status.pending")}</SelectItem>
          <SelectItem value="published">{t("status.published")}</SelectItem>
          <SelectItem value="rejected">{t("status.rejected")}</SelectItem>
          <SelectItem value="draft">{t("status.draft")}</SelectItem>
          <SelectItem value="all">{t("admin.allStatuses")}</SelectItem>
        </SelectContent>
      </Select>

      <Loadable query={list}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState text={t("admin.none")} />
          ) : (
            <ul className="space-y-3">
              {rows.map((a) => (
                <li key={a.id} className="flex flex-col gap-4 rounded-xl border bg-card p-4 lg:flex-row lg:items-center">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={a.status} />
                      <ReliabilityBadge value={a.reliability} />
                      {a.is_featured ? <Star className="size-4 fill-sunset text-sunset" aria-label={t("admin.feature")} /> : null}
                    </div>
                    <p className="truncate font-semibold">{a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.author ? `@${a.author.username}` : t("common.team")} · {a.category ? pick(lang, a.category.name_pt, a.category.name_en) : ""} · {formatDate(a.created_at, lang)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link to="/artigo/$slug" params={{ slug: a.slug }}>
                        <Eye /> {t("common.view")}
                      </Link>
                    </Button>
                    {isAdmin ? (
                      <>
                        <Button asChild variant="outline" size="sm">
                          <Link to="/escrever" search={{ id: a.id }}>
                            <PenLine /> {t("common.edit")}
                          </Link>
                        </Button>
                        {a.status !== "published" ? (
                          <Button size="sm" onClick={() => void run(supabase.from("articles").update({ status: "published", rejection_reason: null }).eq("id", a.id))}>
                            <Check /> {t("admin.approve")}
                          </Button>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => void run(supabase.from("articles").update({ is_featured: !a.is_featured }).eq("id", a.id))}>
                            <Star /> {t(a.is_featured ? "admin.unfeature" : "admin.feature")}
                          </Button>
                        )}
                        {a.status !== "rejected" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setReason("");
                              setRejecting(a);
                            }}
                          >
                            <X /> {t("admin.reject")}
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={t("common.delete")}
                          onClick={() => {
                            if (window.confirm(t("common.confirmDelete"))) void run(supabase.from("articles").delete().eq("id", a.id));
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </Loadable>

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("admin.reject")}: {rejecting?.title}
            </DialogTitle>
          </DialogHeader>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4} maxLength={500} placeholder={t("admin.rejectReason")} aria-label={t("admin.rejectReason")} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejecting(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!rejecting) return;
                void run(supabase.from("articles").update({ status: "rejected", rejection_reason: reason.trim() || null, is_featured: false }).eq("id", rejecting.id));
                setRejecting(null);
              }}
            >
              {t("admin.reject")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CommentsTab() {
  const { t, lang } = useI18n();
  const refresh = useRefresh();
  const list = useQuery({
    queryKey: [...KEY, "comments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("comments")
        .select("id, content, created_at, author:profiles(username, avatar_url), article:articles(slug, title)")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as unknown as {
        id: string;
        content: string;
        created_at: string;
        author: { username: string; avatar_url: string | null } | null;
        article: { slug: string; title: string } | null;
      }[];
    },
  });
  const remove = async (id: string) => {
    if (!window.confirm(t("common.confirmDelete"))) return;
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) return void toast.error(t("common.error"));
    void refresh();
  };
  return (
    <Loadable query={list}>
      {(rows) =>
        rows.length === 0 ? (
          <EmptyState text={t("admin.none")} />
        ) : (
          <ul className="space-y-3">
            {rows.map((c) => (
              <li key={c.id} className="flex items-start gap-3 rounded-xl border bg-card p-4">
                <UserAvatar user={c.author} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">
                    @{c.author?.username} · {formatDate(c.created_at, lang)}
                    {c.article ? (
                      <>
                        {" · "}
                        <Link to="/artigo/$slug" params={{ slug: c.article.slug }} className="text-primary hover:underline">
                          {c.article.title}
                        </Link>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-1 whitespace-pre-line break-words text-sm">{c.content}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => void remove(c.id)} aria-label={t("common.delete")}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )
      }
    </Loadable>
  );
}

function ReportsTab() {
  const { t, lang } = useI18n();
  const refresh = useRefresh();
  const list = useQuery({
    queryKey: [...KEY, "reports"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reports")
        .select("id, reason, created_at, reporter:profiles(username), article:articles(slug, title), comment:comments(id, content, article:articles(slug))")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as unknown as {
        id: string;
        reason: string;
        created_at: string;
        reporter: { username: string } | null;
        article: { slug: string; title: string } | null;
        comment: { id: string; content: string; article: { slug: string } | null } | null;
      }[];
    },
  });

  const close = async (id: string, status: "resolved" | "dismissed") => {
    const { error } = await supabase.from("reports").update({ status }).eq("id", id);
    if (error) return void toast.error(t("common.error"));
    toast.success(t("admin.done"));
    void refresh();
  };
  const removeComment = async (commentId: string) => {
    if (!window.confirm(t("common.confirmDelete"))) return;
    const { error } = await supabase.from("comments").delete().eq("id", commentId);
    if (error) return void toast.error(t("common.error"));
    void refresh();
  };

  return (
    <Loadable query={list}>
      {(rows) =>
        rows.length === 0 ? (
          <EmptyState text={t("admin.none")} />
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => {
              const slug = r.article?.slug ?? r.comment?.article?.slug;
              return (
                <li key={r.id} className="space-y-3 rounded-xl border bg-card p-4">
                  <p className="text-xs text-muted-foreground">
                    {r.comment ? t("admin.reportedComment") : t("admin.reportedArticle")} · @{r.reporter?.username} · {formatDate(r.created_at, lang)}
                  </p>
                  {r.article ? <p className="font-semibold">{r.article.title}</p> : null}
                  {r.comment ? <blockquote className="border-l-2 border-primary pl-3 text-sm text-foreground/85">{r.comment.content}</blockquote> : null}
                  <p className="whitespace-pre-line break-words text-sm">{r.reason}</p>
                  <div className="flex flex-wrap gap-2">
                    {slug ? (
                      <Button asChild variant="outline" size="sm">
                        <Link to="/artigo/$slug" params={{ slug }}>
                          <Eye /> {t("common.view")}
                        </Link>
                      </Button>
                    ) : null}
                    {r.comment ? (
                      <Button variant="outline" size="sm" onClick={() => void removeComment(r.comment!.id)}>
                        <Trash2 /> {t("common.delete")}
                      </Button>
                    ) : null}
                    <Button size="sm" onClick={() => void close(r.id, "resolved")}>
                      <Check /> {t("admin.resolve")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void close(r.id, "dismissed")}>
                      {t("admin.dismiss")}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      }
    </Loadable>
  );
}

function UsersTab() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const refresh = useRefresh();
  const list = useQuery({
    queryKey: [...KEY, "users"],
    queryFn: async () => {
      const [profiles, roles] = await Promise.all([
        supabase.from("profiles").select("id, username, display_name, avatar_url, created_at").order("created_at", { ascending: false }).limit(500),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      if (profiles.error) throw profiles.error;
      if (roles.error) throw roles.error;
      const byUser = new Map<string, string[]>();
      for (const r of roles.data) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r.role]);
      return profiles.data.map((p) => ({ ...p, roles: byUser.get(p.id) ?? [] }));
    },
  });

  const setRole = async (userId: string, role: "admin" | "moderator", grant: boolean) => {
    const { error } = grant
      ? await supabase.from("user_roles").insert({ user_id: userId, role })
      : await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role);
    if (error) return void toast.error(t("common.error"));
    toast.success(t("admin.done"));
    void refresh();
  };

  return (
    <Loadable query={list}>
      {(rows) => (
        <ul className="space-y-3">
          {rows.map((p) => {
            const admin = p.roles.includes("admin");
            const mod = p.roles.includes("moderator");
            return (
              <li key={p.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
                <UserAvatar user={p} className="size-10" />
                <div className="min-w-0 flex-1">
                  <Link to="/perfil/$username" params={{ username: p.username }} className="font-semibold hover:text-primary">
                    {p.display_name || p.username}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    @{p.username} · {formatDate(p.created_at, lang)} · {admin ? t("admin.roleAdmin") : mod ? t("admin.roleMod") : t("admin.roleUser")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => void setRole(p.id, "moderator", !mod)}>
                    {t(mod ? "admin.removeMod" : "admin.makeMod")}
                  </Button>
                  {p.id !== user?.id ? (
                    <Button variant="outline" size="sm" onClick={() => void setRole(p.id, "admin", !admin)}>
                      {t(admin ? "admin.removeAdmin" : "admin.makeAdmin")}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Loadable>
  );
}

type CategoryForm = { id: string | null; slug: string; name_pt: string; name_en: string; description_pt: string; description_en: string; image_url: string; sort_order: number };

function CategoriesTab() {
  const { t, lang } = useI18n();
  const refresh = useRefresh();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CategoryForm | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useQuery({
    queryKey: [...KEY, "categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("*").order("sort_order");
      if (error) throw error;
      return data as Category[];
    },
  });

  const done = () => {
    toast.success(t("admin.done"));
    void refresh();
    void queryClient.invalidateQueries({ queryKey: ["categories"] });
  };

  const save = async () => {
    if (!form) return;
    const slug = slugify(form.slug || form.name_pt);
    if (!slug || form.name_pt.trim().length < 2) return void toast.error(t("common.error"));
    setBusy(true);
    const payload = {
      slug,
      name_pt: form.name_pt.trim(),
      name_en: form.name_en.trim() || form.name_pt.trim(),
      description_pt: form.description_pt.trim(),
      description_en: form.description_en.trim(),
      image_url: form.image_url.trim() || null,
      sort_order: form.sort_order,
    };
    const { error } = form.id ? await supabase.from("categories").update(payload).eq("id", form.id) : await supabase.from("categories").insert(payload);
    setBusy(false);
    if (error) return void toast.error(t("common.error"));
    setForm(null);
    done();
  };

  const remove = async (id: string) => {
    if (!window.confirm(t("common.confirmDelete"))) return;
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) return void toast.error(t("admin.categoryInUse"));
    done();
  };

  const field = (key: keyof Omit<CategoryForm, "id" | "sort_order">, label: string, long?: boolean) => (
    <div className="space-y-1.5">
      <Label htmlFor={`cat-${key}`}>{label}</Label>
      {long ? (
        <Textarea id={`cat-${key}`} rows={2} maxLength={300} value={form?.[key] ?? ""} onChange={(e) => setForm((f) => (f ? { ...f, [key]: e.target.value } : f))} />
      ) : (
        <Input id={`cat-${key}`} maxLength={200} value={form?.[key] ?? ""} onChange={(e) => setForm((f) => (f ? { ...f, [key]: e.target.value } : f))} />
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <Loadable query={list}>
        {(rows) => (
          <>
            <Button
              variant="hero"
              onClick={() => setForm({ id: null, slug: "", name_pt: "", name_en: "", description_pt: "", description_en: "", image_url: "", sort_order: rows.length + 1 })}
            >
              <Plus /> {t("admin.newCategory")}
            </Button>
            <ul className="space-y-3">
              {rows.map((c) => (
                <li key={c.id} className="flex items-center gap-4 rounded-xl border bg-card p-3">
                  {imageSrc(c.image_url) ? <img src={imageSrc(c.image_url)!} alt="" loading="lazy" className="hidden aspect-video w-28 rounded-md object-cover sm:block" /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {c.sort_order}. {pick(lang, c.name_pt, c.name_en)}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">/categoria/{c.slug}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setForm({ id: c.id, slug: c.slug, name_pt: c.name_pt, name_en: c.name_en, description_pt: c.description_pt, description_en: c.description_en, image_url: c.image_url ?? "", sort_order: c.sort_order })}
                  >
                    <PenLine /> {t("common.edit")}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void remove(c.id)} aria-label={t("common.delete")}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Loadable>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form?.id ? t("common.edit") : t("admin.newCategory")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {field("name_pt", t("admin.namePt"))}
            {field("name_en", t("admin.nameEn"))}
            {field("slug", t("admin.slug"))}
            {field("description_pt", t("admin.descPt"), true)}
            {field("description_en", t("admin.descEn"), true)}
            {field("image_url", t("admin.image"))}
            <div className="space-y-1.5">
              <Label htmlFor="cat-order">{t("admin.order")}</Label>
              <Input id="cat-order" type="number" min={0} max={999} value={form?.sort_order ?? 0} onChange={(e) => setForm((f) => (f ? { ...f, sort_order: Number(e.target.value) || 0 } : f))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={() => void save()} disabled={busy}>
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
