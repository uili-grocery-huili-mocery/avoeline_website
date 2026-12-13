import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { DEFAULT_OG_IMAGE, getSiteOrigin } from "@/src/features/website/pageMetadata";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { ToastProvider } from "@/src/shared_components/ui/Toast";

// Cobalt design system (DESIGN.md): one display face everywhere — page titles, KPI
// numbers, card titles, marketing heroes. Text is Inter, codes JetBrains Mono.
const bricolage = Bricolage_Grotesque({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const inter = Inter({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  // Mono is only used on the marketing pages — don't preload its files on every route.
  preload: false,
});

export const metadata: Metadata = {
  // Makes relative image URLs (link previews) absolute on whatever domain we run on.
  metadataBase: new URL(getSiteOrigin()),
  title: "Avoeline — Event Management Platform",
  description:
    "Avoeline helps organizers plan, execute, and analyse events — while connecting them with the best vendors in one place.",
  openGraph: {
    siteName: "Avoeline",
    type: "website",
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", images: [DEFAULT_OG_IMAGE] },
  verification: {
    google: "Bo1baJxtjhLB4HXAPwN6ATf5nsgYrPx1DkjrkXY48xY",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      // Matches globals.css `scroll-behavior: smooth` so Next route transitions
      // can opt out correctly (see missing-data-scroll-behavior docs).
      data-scroll-behavior="smooth"
      // The script below stamps data-theme onto this element before React hydrates,
      // so the server HTML and the client DOM legitimately differ by one attribute.
      suppressHydrationWarning
      className={`${bricolage.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      {/* children stay a server-rendered slot, so mounting the provider here
          costs nothing -- no page becomes a Client Component because of it. */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {/* Theme, resolved before first paint. This has to be a blocking inline
            script: anything deferred — an effect, a module import, even
            next/script — runs after the first paint, and the user sees a white
            flash before dark mode lands. Stored choice wins; the OS preference is
            only the fallback, which is why the toggle can override it in both
            directions. Key is duplicated from ThemeToggle.tsx because this string
            is injected before any module exists to import from. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('avoeline-theme');" +
              "if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}" +
              "document.documentElement.dataset.theme=t}catch(e){}})()",
          }}
        />
        <ToastProvider>{children}</ToastProvider>
        {/* Vercel serves /_vercel/speed-insights only on its platform; elsewhere (local,
            self-hosted VPS) the script 404s and logs a console error on every page. */}
        {process.env.VERCEL === "1" ? <SpeedInsights /> : null}
      </body>
    </html>
  );
}
