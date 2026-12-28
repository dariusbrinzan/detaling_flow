import { getTranslation } from "@/lib/translate-server"
import { Field, RecordForm } from "@/components/record-form"
import { Empty } from "@/components/records"
import { requireStudio } from "@/lib/workspace"
import { removeFile, uploadFile } from "./file-actions"

export async function CustomerFiles({ slug, customer, vehicle, inspection }: { slug: string; customer: string; vehicle?: string; inspection?: string }) {
  const t = await getTranslation()
  const { db, studio, role, userId } = await requireStudio(slug)
  let query = db.from("customer_files").select("id, file_name, mime_type, uploaded_by")
    .eq("studio_id", studio.id).eq("customer_id", customer).order("created_at", { ascending: false })
  if (vehicle) query = query.eq("vehicle_id", vehicle)
  if (inspection) query = query.eq("inspection_id", inspection)
  const { data, error } = await query
  if (error) throw new Error("Unable to load documents", { cause: error })

  return <div className="space-y-4">
    {data.length === 0 && <Empty>{t("No files uploaded.")}</Empty>}
    {data.length > 0 && <ul className="divide-y divide-border">
      {data.map((file) => <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <a className="break-all text-sm text-primary hover:underline" href={`/${slug}/file/${file.id}`} target="_blank" rel="noreferrer">{file.file_name}</a>
        {(role !== "detailer" || file.uploaded_by === userId) && <RecordForm compact action={removeFile.bind(null, slug, file.id)} label={t("Remove file")} />}
      </li>)}
    </ul>}
    <RecordForm action={uploadFile.bind(null, slug, customer, vehicle ?? null, inspection ?? null)} label={t("Upload file")}>
      <Field label={vehicle ? t("Vehicle photo (up to 4 MB)") : t("Document or photo (up to 4 MB)")}>
        <input className="control" name="file" type="file" capture={inspection ? "environment" : undefined} accept={vehicle ? "image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp,application/pdf"} required />
      </Field>
    </RecordForm>
  </div>
}
