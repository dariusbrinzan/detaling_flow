import type { Metadata } from "next"
import { cookies } from "next/headers"
import { LanguageProvider, LanguageSwitcher } from "@/components/language"
import { getUiLanguage } from "@/lib/ui-language-server"
import "./globals.css"

export const metadata: Metadata = {
  title: { default: "DetailFlow", template: "%s · DetailFlow" },
  description: "Operations for automotive detailing studios.",
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [cookieStore, language] = await Promise.all([cookies(), getUiLanguage()])
  return <html lang={language} className={cookieStore.get("theme")?.value === "dark" ? "dark" : undefined}>
    <body><LanguageProvider language={language}>
      <div className="public-language mx-auto flex max-w-[1480px] justify-end px-4 pt-3 sm:px-7"><LanguageSwitcher /></div>
      {children}
    </LanguageProvider></body>
  </html>
}
