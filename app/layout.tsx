import type { Metadata, Viewport } from "next";
import { Archivo, Public_Sans } from "next/font/google";
import { ThemeProvider } from "@/components/theme";
import { PREPAINT } from "@/components/theme/store";
import { ToastProvider } from "@/components/ui";
import { LangProvider } from "@/lib/hooks/lang";
import { say } from "@/lib/i18n";
import { currentLang } from "@/lib/server/lang";
import "./globals.css";

// Downloaded at build time and served by us. Students' browsers never contact a font host.
const board = Archivo({ subsets: ["latin", "latin-ext", "vietnamese"], axes: ["wdth"], variable: "--font-board" });
const text = Public_Sans({ subsets: ["latin", "latin-ext", "vietnamese"], variable: "--font-text" });

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { default: "Opening Bell", template: "%s | Opening Bell" },
    description: say(await currentLang(), "A stock market game for the classroom. Start with $10,000 of pretend money and trade at real prices."),
    robots: { index: false, follow: false },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = await currentLang();
  return (
    <html lang={lang} data-theme="light" data-accent="blue" data-density="comfortable" className={`${board.variable} ${text.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
      </head>
      <body>
        <LangProvider initial={lang}>
          <ThemeProvider>
            <ToastProvider>{children}</ToastProvider>
          </ThemeProvider>
        </LangProvider>
      </body>
    </html>
  );
}
