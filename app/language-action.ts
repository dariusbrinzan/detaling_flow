"use server"

import { cookies } from "next/headers"
import { languageCookie } from "@/lib/ui-language"

export async function changeLanguage(language: string) {
  if (language !== "en" && language !== "ro") return
  const jar = await cookies()
  jar.set(languageCookie, language, {
    path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 365,
  })
}
