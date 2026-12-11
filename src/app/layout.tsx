import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import { getCurrentUser } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Daymark", template: "%s · Daymark" },
  description: "Your personal operating system for daily progress.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
    { media: "(prefers-color-scheme: light)", color: "#fafafb" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch(() => null);
  const theme = user?.settings.theme ?? "dark";
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${theme === "light" ? "" : "dark"}`} suppressHydrationWarning>
      <head>
        {theme === "system" && (
          <script
            dangerouslySetInnerHTML={{
              __html: `try{if(!window.matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.classList.remove('dark')}catch(e){}`,
            }}
          />
        )}
      </head>
      <body className="min-h-dvh">
        {children}
        <Toaster
          position="bottom-right"
          theme={theme === "light" ? "light" : "dark"}
          toastOptions={{ classNames: { toast: "!bg-panel !border-border !text-fg !text-[13px] !shadow-pop !rounded-lg", description: "!text-muted" } }}
        />
      </body>
    </html>
  );
}
