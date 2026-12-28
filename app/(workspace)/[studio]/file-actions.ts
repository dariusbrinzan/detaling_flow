"use server"

import { revalidatePath } from "next/cache"
import { identifier, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

function hasExpectedHeader(mime: string, bytes: Buffer) {
  switch (mime) {
    case "image/jpeg": return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    case "image/png": return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    case "image/webp": return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
    case "application/pdf": return bytes.toString("ascii", 0, 5) === "%PDF-"
    default: return false
  }
}

export async function uploadFile(slug: string, customer: string, vehicle: string | null, inspection: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio } = await requireStudio(slug)
  if (!identifier.safeParse(customer).success || (vehicle && !identifier.safeParse(vehicle).success) || (inspection && !identifier.safeParse(inspection).success)) return { error: "Select a valid customer and vehicle." }

  const file = form.get("file")
  if (!(file instanceof File) || file.size < 12 || file.size > 4 * 1024 * 1024) return { error: "Choose a file up to 4 MB." }
  const header = Buffer.from(await file.slice(0, 12).arrayBuffer())
  if (!hasExpectedHeader(file.type, header) || (vehicle && !file.type.startsWith("image/"))) return { error: "Choose an allowed file type." }

  const id = crypto.randomUUID()
  const object_path = `${studio.id}/${customer}/${id}`
  const { error: insertError } = await db.from("customer_files").insert({
    id, studio_id: studio.id, customer_id: customer, vehicle_id: vehicle, inspection_id: inspection,
    object_path, file_name: file.name.slice(0, 180), mime_type: file.type,
  })
  if (insertError) return { error: "Unable to register the file." }
  const { error } = await db.storage.from("customer-files").upload(object_path, file, { contentType: file.type, upsert: false })
  if (error) {
    const { error: cleanupError } = await db.from("customer_files").delete().eq("studio_id", studio.id).eq("id", id)
    if (cleanupError) console.error("Customer file cleanup failed", id, cleanupError.code)
    return { error: "Unable to upload the file." }
  }
  revalidatePath(`/${slug}/customers/${customer}`)
  if (inspection) revalidatePath(`/${slug}/inspections/${inspection}`)
  if (vehicle) revalidatePath(`/${slug}/vehicles/${vehicle}`)
  return { notice: "File uploaded." }
}

export async function removeFile(slug: string, id: string, _: FormState): Promise<FormState> {
  const { db, studio, role, userId } = await requireStudio(slug)
  if (!identifier.safeParse(id).success) return { error: "File not found." }

  const { data } = await db.from("customer_files").select("object_path, customer_id, vehicle_id, inspection_id, uploaded_by")
    .eq("studio_id", studio.id).eq("id", id).maybeSingle()
  if (!data || (role === "detailer" && data.uploaded_by !== userId)) return { error: "You cannot remove this file." }
  const { error: storageError } = await db.storage.from("customer-files").remove([data.object_path])
  if (storageError) return { error: "Unable to remove the stored file." }
  const { error } = await db.from("customer_files").delete().eq("studio_id", studio.id).eq("id", id)
  if (error) return { error: "Unable to remove the file record. Try again." }

  revalidatePath(`/${slug}/customers/${data.customer_id}`)
  if (data.inspection_id) revalidatePath(`/${slug}/inspections/${data.inspection_id}`)
  if (data.vehicle_id) revalidatePath(`/${slug}/vehicles/${data.vehicle_id}`)
  return { notice: "File removed." }
}
