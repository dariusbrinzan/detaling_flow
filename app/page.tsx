import { redirect } from "next/navigation"
import { getWorkspaces } from "@/lib/workspace"

export default async function Home() {
  const workspaces = await getWorkspaces()
  redirect(workspaces[0] ? `/${workspaces[0].studios.slug}` : "/setup")
}
