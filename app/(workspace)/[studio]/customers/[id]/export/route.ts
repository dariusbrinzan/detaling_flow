import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function GET(_: Request, { params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio: slug, id } = await params
  const { db, role, studio } = await requireStudio(slug)
  if ((role !== "owner" && role !== "manager") || !identifier.safeParse(id).success) return new Response(null, { status: 404 })
  const { data, error } = await db.rpc("export_customer", { target_studio: studio.id, target_customer: id })
  if (error || !data) return new Response(null, { status: 404 })

  const files: { object_path: string; file_name: string; mime_type: string; id: string }[] = data.files
  const urls = new Map<string, string>()
  for (let offset = 0; offset < files.length; offset += 50) {
    const { data: signed, error: signingError } = await db.storage.from("customer-files")
      .createSignedUrls(files.slice(offset, offset + 50).map((file) => file.object_path), 600, { download: true })
    if (signingError || !signed) return new Response("Unable to export customer files", { status: 503 })
    for (const file of signed) {
      if (file.path && file.signedUrl) urls.set(file.path, file.signedUrl)
    }
  }

  return new Response(JSON.stringify({
    exported_at: new Date().toISOString(), ...data,
    files: files.map(({ object_path, ...file }) => ({ ...file, download_url: urls.get(object_path) ?? null })),
  }, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="customer-${id}.json"`,
      "Cache-Control": "private, no-store",
    },
  })
}
