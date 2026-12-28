import type { Metadata } from "next"
import { cookies } from "next/headers"
import "./globals.css"

export const metadata: Metadata = {
  title: { default: "DetailFlow", template: "%s · DetailFlow" },
  description: "Operations for automotive detailing studios.",
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = (await cookies()).get("theme")?.value
  return <html lang="en" className={theme === "dark" ? "dark" : undefined}><body>{children}</body></html>
}
