import { requireStudio } from "@/lib/workspace"
import { identifier } from "@/lib/forms"

export async function GET(_: Request, { params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio: slug, id } = await params
  const { studio, db } = await requireStudio(slug)
  if (!identifier.safeParse(id).success) return new Response(null, { status: 404 })
  const { data, error } = await db.from("customer_files").select("object_path, file_name, mime_type")
    .eq("studio_id", studio.id).eq("id", id).maybeSingle()
  if (error || !data) return new Response(null, { status: 404 })

  const { data: signed } = await db.storage.from("customer-files").createSignedUrl(data.object_path, 60, {
    download: data.mime_type === "application/pdf" ? data.file_name : false,
  })
  if (!signed) return new Response(null, { status: 404 })
  return new Response(null, {
    status: 303,
    headers: { Location: signed.signedUrl, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  })
}
