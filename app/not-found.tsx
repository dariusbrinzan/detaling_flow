import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default async function NotFound() {
  const t = await getTranslation()
  return <main className="mx-auto max-w-lg px-4 py-12">
    <div className="panel space-y-4 p-6">
      <h1 className="text-2xl font-semibold">{t("Page unavailable")}</h1>
      <p className="text-sm text-muted-foreground">{t("Check the URL or ask your studio for a new link.")}</p>
      <Button asChild variant="outline"><Link href="/">{t("Open DetailFlow")}</Link></Button>
    </div>
  </main>
}
