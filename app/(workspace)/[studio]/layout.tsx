import Link from "next/link"
import { getEntitlements } from "@/lib/billing/server"
import { dictionary } from "@/lib/i18n"
import { getUiLanguage } from "@/lib/ui-language-server"
import { requireStudio } from "@/lib/workspace"
import { WorkspaceShell } from "@/components/workspace-shell"

export default async function StudioLayout({ children, params }: {
  children: React.ReactNode
  params: Promise<{ studio: string }>
}) {
  const { studio } = await params
  const [{ studio: current, name, role, workspaces }, access] = await Promise.all([requireStudio(studio), getEntitlements(studio)])
  const language = await getUiLanguage()
  const copy = dictionary(language)

  return <WorkspaceShell
    studio={current}
    name={name}
    role={role}
    workspaces={workspaces.map(({ studios }) => ({ name: studios.name, slug: studios.slug }))}
  >
    {!access.core && <p className="mb-4 rounded-lg border border-border bg-card px-4 py-3 text-sm" lang={language}>
      {copy.trialExpired} {(role === "owner" || role === "manager") && <Link className="ml-1 text-primary hover:underline" href={`/${studio}/billing`}>{copy.billing}</Link>}
    </p>}
    {children}
  </WorkspaceShell>
}
