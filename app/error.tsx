"use client"

import { useTranslation } from "@/components/language"
import { Button } from "@/components/ui/button"

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslation()
  return <main className="mx-auto max-w-lg px-4 py-12">
    <div className="panel space-y-4 p-6">
      <h1 className="text-2xl font-semibold">{t("We couldn’t load this page")}</h1>
      <p className="text-sm text-muted-foreground">{t("Try again in a moment.")}</p>
      <Button type="button" onClick={reset}>{t("Try again")}</Button>
    </div>
  </main>
}
