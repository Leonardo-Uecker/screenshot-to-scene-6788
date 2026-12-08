import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, FileText, Heart, LogOut, Menu, PenLine, Settings, Shield, User as UserIcon } from "lucide-react";
import { useState } from "react";

import { SearchBox } from "@/components/search-box";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { UserAvatar } from "@/components/wiki";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useSignOut } from "@/lib/auth";
import { useI18n, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn("font-display text-lg font-extrabold tracking-tight", className)} aria-label="GTA VI WIKI">
      <span className="text-gradient-sunset">GTA VI</span> <span className="text-foreground">WIKI</span>
    </Link>
  );
}

function LanguageSwitch() {
  const { lang, setLang, t } = useI18n();
  const options: { id: Lang; label: string }[] = [
    { id: "pt", label: "PT" },
    { id: "en", label: "EN" },
  ];
  return (
    <div role="group" aria-label={t("nav.language")} className="flex rounded-full border p-0.5 text-xs font-semibold">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={lang === o.id}
          onClick={() => setLang(o.id)}
          className={cn("rounded-full px-2.5 py-1 transition", lang === o.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function useUnreadCount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", "unread", user?.id],
    enabled: !!user,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("read", false);
      return count ?? 0;
    },
  });
}

const linkCls = "rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition hover:text-foreground";
const activeCls = { className: cn(linkCls, "text-foreground") };

export function SiteHeader() {
  const { t } = useI18n();
  const { user, ready, profile, isStaff } = useAuth();
  const signOut = useSignOut();
  const unread = useUnreadCount();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const close = () => {
    setMenuOpen(false);
    setAccountOpen(false);
  };

  const nav = (
    <>
      <Link to="/" className={linkCls} activeProps={activeCls} activeOptions={{ exact: true }} onClick={close}>
        {t("nav.home")}
      </Link>
      <Link to="/categorias" className={linkCls} activeProps={activeCls} onClick={close}>
        {t("nav.categories")}
      </Link>
      <Link to="/comunidade" className={linkCls} activeProps={activeCls} onClick={close}>
        {t("nav.community")}
      </Link>
      <Link to="/categoria/$slug" params={{ slug: "noticias" }} className={linkCls} activeProps={activeCls} onClick={close}>
        {t("nav.news")}
      </Link>
    </>
  );

  const memberLinks = user ? (
    <>
      {profile ? (
        <MenuLink to="/perfil/$username" params={{ username: profile.username }} icon={UserIcon} label={t("nav.profile")} onClick={close} />
      ) : null}
      <MenuLink to="/escrever" icon={PenLine} label={t("nav.write")} onClick={close} />
      <MenuLink to="/meus-artigos" icon={FileText} label={t("nav.myArticles")} onClick={close} />
      <MenuLink to="/favoritos" icon={Heart} label={t("nav.favorites")} onClick={close} />
      <MenuLink to="/notificacoes" icon={Bell} label={`${t("nav.notifications")}${unread.data ? ` (${unread.data})` : ""}`} onClick={close} />
      <MenuLink to="/conta" icon={Settings} label={t("nav.account")} onClick={close} />
      {isStaff ? <MenuLink to="/admin" icon={Shield} label={t("nav.admin")} onClick={close} /> : null}
    </>
  ) : null;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav className="ml-2 hidden items-center lg:flex" aria-label="Principal">
          {nav}
        </nav>
        <div className="ml-auto hidden max-w-xs flex-1 md:block">
          <SearchBox />
        </div>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <div className="hidden sm:block">
            <LanguageSwitch />
          </div>
          {!ready ? (
            <span className="size-9" />
          ) : user ? (
            <DropdownMenu open={accountOpen} onOpenChange={setAccountOpen}>
              <DropdownMenuTrigger asChild>
                <button className="relative hidden rounded-full outline-none ring-primary focus-visible:ring-2 sm:block" aria-label={t("nav.account")}>
                  <UserAvatar user={profile ?? { username: user.email ?? "u", avatar_url: null }} className="size-9" />
                  {unread.data ? <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-background bg-primary" /> : null}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="truncate">{profile?.display_name || profile?.username || user.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="flex flex-col">{memberLinks}</div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void signOut()}>
                  <LogOut className="size-4" /> {t("nav.logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Button asChild variant="ghost" size="sm">
                <Link to="/auth">{t("nav.login")}</Link>
              </Button>
              <Button asChild variant="hero" size="sm">
                <Link to="/auth" search={{ mode: "signup" }}>
                  {t("nav.signup")}
                </Link>
              </Button>
            </div>
          )}

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="lg:hidden" aria-label={t("nav.menu")}>
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="flex w-[88vw] max-w-sm flex-col gap-5 overflow-y-auto">
              <SheetHeader>
                <SheetTitle className="text-left">
                  <Logo />
                </SheetTitle>
              </SheetHeader>
              <SearchBox onNavigate={close} />
              <nav className="flex flex-col [&>a]:py-3 [&>a]:text-base" aria-label={t("nav.menu")}>
                {nav}
              </nav>
              <div className="border-t pt-4">
                {user ? (
                  <div className="flex flex-col">
                    {memberLinks}
                    <button
                      onClick={() => {
                        close();
                        void signOut();
                      }}
                      className="flex items-center gap-3 rounded-md px-2 py-3 text-left text-sm hover:bg-accent"
                    >
                      <LogOut className="size-4" /> {t("nav.logout")}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Button asChild variant="outline" size="lg">
                      <Link to="/auth" onClick={close}>
                        {t("nav.login")}
                      </Link>
                    </Button>
                    <Button asChild variant="hero" size="lg">
                      <Link to="/auth" search={{ mode: "signup" }} onClick={close}>
                        {t("nav.signup")}
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
              <div className="mt-auto flex items-center justify-between border-t pt-4 text-sm text-muted-foreground">
                {t("nav.language")}
                <LanguageSwitch />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      <div className="border-t px-4 py-2 md:hidden">
        <SearchBox />
      </div>
    </header>
  );
}

type MenuLinkProps = {
  icon: typeof Bell;
  label: string;
  onClick: () => void;
} & (
  | { to: "/escrever" | "/meus-artigos" | "/favoritos" | "/notificacoes" | "/conta" | "/admin"; params?: never }
  | { to: "/perfil/$username"; params: { username: string } }
);

function MenuLink(props: MenuLinkProps) {
  const cls = "flex items-center gap-3 rounded-md px-2 py-2.5 text-sm hover:bg-accent sm:py-2";
  const inner = (
    <>
      <props.icon className="size-4 text-muted-foreground" aria-hidden="true" /> {props.label}
    </>
  );
  if (props.to === "/perfil/$username") {
    return (
      <Link to={props.to} params={props.params} onClick={props.onClick} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <Link to={props.to} onClick={props.onClick} className={cls}>
      {inner}
    </Link>
  );
}
