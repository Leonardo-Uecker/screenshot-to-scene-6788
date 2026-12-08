import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { SiteFooter } from "../components/site-footer";
import { SiteHeader } from "../components/site-header";
import { Toaster } from "../components/ui/sonner";
import { AuthProvider } from "../lib/auth";
import { I18nProvider, useI18n } from "../lib/i18n";
import { reportLovableError } from "../lib/lovable-error-reporting";

const btn =
  "inline-flex items-center justify-center rounded-md bg-gradient-sunset px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:scale-[1.03]";

function NotFoundComponent() {
  const { t } = useI18n();
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-24">
      <div className="max-w-md text-center">
        <p className="font-display text-8xl font-extrabold text-gradient-sunset">404</p>
        <h1 className="mt-4 text-xl font-semibold">{t("nf.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("nf.text")}</p>
        <div className="mt-6">
          <Link to="/" className={btn}>
            {t("nf.home")}
          </Link>
        </div>
      </div>
    </main>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const { t } = useI18n();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-24">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight">{t("common.error")}</h1>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className={btn}
          >
            {t("common.retry")}
          </button>
          <a href="/" className="inline-flex items-center justify-center rounded-md border px-5 py-2.5 text-sm font-medium hover:bg-accent">
            {t("nf.home")}
          </a>
        </div>
      </div>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "GTA VI WIKI — Enciclopédia de Grand Theft Auto VI" },
      { name: "description", content: "Enciclopédia colaborativa de fãs sobre o universo de Grand Theft Auto VI: história, mapa, veículos, curiosidades e teorias." },
      { name: "author", content: "GTA VI WIKI" },
      { name: "theme-color", content: "#150f24" },
      { property: "og:site_name", content: "GTA VI WIKI" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Unbounded:wght@500;700;800&display=swap",
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AuthProvider>
          <div className="flex min-h-screen flex-col">
            <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
              Pular para o conteúdo
            </a>
            <SiteHeader />
            <div id="conteudo" className="flex flex-1 flex-col">
              {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
              <Outlet />
            </div>
            <SiteFooter />
          </div>
          <Toaster theme="dark" position="top-center" richColors />
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
