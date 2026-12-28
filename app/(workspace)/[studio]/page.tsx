import { requireStudio } from "@/lib/workspace"

export default async function Overview({ params }: { params: Promise<{ studio: string }> }) {
  const { studio } = await requireStudio((await params).studio)
  return <>
    <h1 className="text-3xl font-semibold tracking-tight">Overview</h1>
    <p className="mt-2 text-sm text-muted-foreground">{studio.name}</p>
  </>
}
