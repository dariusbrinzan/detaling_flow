import "server-only"
import { cookies } from "next/headers"
import { cache } from "react"
import { languageCookie, uiLanguage } from "./ui-language"

export const getUiLanguage = cache(async () => uiLanguage((await cookies()).get(languageCookie)?.value))
