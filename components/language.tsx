"use client"

import { createContext, useContext, useTransition, type ReactNode } from "react"
import { Globe } from "lucide-react"
import { changeLanguage } from "@/app/language-action"
import type { UiLanguage } from "@/lib/ui-language"
import { translate } from "@/lib/strings"
import { Button } from "./ui/button"

const Language = createContext<UiLanguage>("en")

export function LanguageProvider({ language, children }: { language: UiLanguage; children: ReactNode }) {
  return <Language.Provider value={language}>{children}</Language.Provider>
}

export function useUiLanguage() {
  return useContext(Language)
}

export function useTranslation() {
  const language = useUiLanguage()
  return (key: string, ...args: (string | number)[]) => translate(language, key, ...args)
}

export function LanguageSwitcher() {
  const language = useUiLanguage()
  const t = useTranslation()
  const [pending, startTransition] = useTransition()
  const next = language === "en" ? "ro" : "en"
  const title = t("Switch to Romanian")

  return <Button type="button" variant="outline" aria-label={title} title={title} disabled={pending}
    className="shrink-0 gap-1.5 px-2.5 tabular-nums"
    onClick={() => startTransition(() => changeLanguage(next))}>
    <Globe aria-hidden /><span>{next.toUpperCase()}</span>
  </Button>
}
