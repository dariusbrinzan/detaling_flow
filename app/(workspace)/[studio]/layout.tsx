import { requireStudio } from "@/lib/workspace"
import { WorkspaceShell } from "@/components/workspace-shell"

export default async function StudioLayout({ children, params }: {
  children: React.ReactNode
  params: Promise<{ studio: string }>
}) {
  const { studio } = await params
  const { studio: current, name, role, workspaces } = await requireStudio(studio)

  return <WorkspaceShell
    studio={current}
    name={name}
    role={role}
    workspaces={workspaces.map(({ studios }) => ({ name: studios.name, slug: studios.slug }))}
  >{children}</WorkspaceShell>
}
