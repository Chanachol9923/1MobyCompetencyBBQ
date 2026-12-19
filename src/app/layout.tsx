import type { Metadata } from "next";
import { LITE_COOKIE } from "@/lib/lite-cookie";
import { LiteWatch } from "@/components/layout/LiteWatch";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import "./globals.css";
import { UiProvider } from "@/lib/ui-state";
import { UndoProvider } from "@/lib/undo";
import { LANG_COOKIE } from "@/lib/lang-cookie";
import { THEME_COOKIE } from "@/lib/theme-cookie";
import { Toast } from "@/components/layout/Toast";

// Self-hosted from npm rather than fetched from Google Fonts at build time, so
// a build never depends on (or breaks with) the Google Fonts CSS format.
const geologica = localFont({
  src: "../../node_modules/@fontsource-variable/geologica/files/geologica-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-geologica",
  display: "swap",
});

// The same for Thai, which Geologica has none of: without it every computer drew
// the Thai of the live site in a font of its own. Of the open fonts Anuphan is
// the nearest to MeroThai; a little larger, it has the same size beside Latin.
const anuphan = localFont({
  src: "../../node_modules/@fontsource-variable/anuphan/files/anuphan-thai-wght-normal.woff2",
  weight: "100 700",
  variable: "--font-anuphan",
  display: "swap",
  declarations: [
    { prop: "unicode-range", value: "U+0E00-0E7F, U+200B-200D, U+25CC" },
    { prop: "size-adjust", value: "106%" },
  ],
});

export const metadata: Metadata = {
  // a page names itself ("IDP") and gets the suffix; pages without one show the product name
  title: { template: "%s · 1Moby", default: "1Moby · Comprehensive Assessment System" },
  description:
    "1Moby competency assessment, individual development plans and learning.",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // the language is a cookie as well as a local preference, so the server
  // renders the page in Thai straight away instead of flashing English first
  const jar = await cookies();
  const lang = jar.get(LANG_COOKIE)?.value === "th" ? "th" : "en";
  // the theme likewise, so a dark page is dark from its first paint
  const theme = jar.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  // a computer found to lag gets the light look from the first paint (LiteWatch)
  const lite = jar.get(LITE_COOKIE)?.value === "1";
  return (
    <html lang={lang} data-theme={theme} data-lite={lite ? "" : undefined} className={`${geologica.variable} ${anuphan.variable}`}>
      <body className="min-h-screen bg-[var(--color-page)] antialiased">
        <UiProvider initialLang={lang}>
          <UndoProvider>{children}</UndoProvider>
          <Toast />
          <LiteWatch />
        </UiProvider>
      </body>
    </html>
  );
}
