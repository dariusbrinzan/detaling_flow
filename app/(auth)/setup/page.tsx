import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { getWorkspaces } from "@/lib/workspace"
import { SetupForm } from "../forms"

export default async function Setup() {
  const t = await getTranslation()
  const workspaces = await getWorkspaces()
  return <section className="panel p-6 sm:p-8">
    <h1 className="text-2xl font-semibold tracking-tight">{t("Set up your studio")}</h1>
    <p className="mb-6 mt-2 text-sm text-muted-foreground">{t("Choose the name and URL for your workspace.")}</p>
    <SetupForm />
    {workspaces[0] && <Link href={`/${workspaces[0].studios.slug}`} className="mt-4 block text-sm text-primary hover:underline">{t("Back to workspace")}</Link>}
  </section>
}
