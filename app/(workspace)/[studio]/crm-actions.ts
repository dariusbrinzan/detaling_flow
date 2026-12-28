"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { fields, formError, identifier, minorUnits, notes, optionalDate, optionalText, text, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

const customerInput = z.object({
  full_name: text(160),
  email: z.union([z.email().max(254), z.literal("")]).transform((value) => value || null),
  phone: optionalText(40),
  notes,
})
const optionalInteger = (min: number, max: number) => z.union([
  z.literal("").transform(() => null),
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max)),
])
const vehicleInput = z.object({
  customer_id: identifier,
  make: text(90),
  model: text(90),
  model_year: optionalInteger(1886, 2200),
  plate: optionalText(30),
  vin: optionalText(17),
  mileage: optionalInteger(0, 100000000),
  color: optionalText(60),
  maintenance_on: optionalDate,
})
const serviceInput = z.object({
  name: text(120),
  description: notes,
  price_minor: minorUnits,
  materials_minor: minorUnits,
  tax_bps: minorUnits.pipe(z.number().max(10000)),
  duration_minutes: z.coerce.number().int().min(1).max(10080),
})

const writeRoles = new Set(["owner", "manager", "receptionist"])

export async function saveCustomer(slug: string, id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (!writeRoles.has(role)) return { error: "Your role cannot edit customers." }
  if (id && !identifier.safeParse(id).success) return { error: "Customer not found." }

  const parsed = customerInput.safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)

  const command = id ? db.from("customers").update(parsed.data).eq("studio_id", studio.id).eq("id", id)
    : db.from("customers").insert({ ...parsed.data, studio_id: studio.id })
  const { data, error } = await command.select("id").single()
  if (error) return { error: "Unable to save the customer." }
  redirect(`/${slug}/customers/${data.id}`)
}

export async function archiveCustomer(slug: string, id: string, archived: boolean, _: FormState): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (!writeRoles.has(role) || !identifier.safeParse(id).success) return { error: "You cannot change this customer." }
  const { error } = await db.from("customers").update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("studio_id", studio.id).eq("id", id).select("id").single()
  if (error) return { error: "Unable to change the customer status." }
  revalidatePath(`/${slug}/customers/${id}`)
  return { notice: archived ? "Customer archived." : "Customer restored." }
}

export async function saveVehicle(slug: string, id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (!writeRoles.has(role)) return { error: "Your role cannot edit vehicles." }
  if (id && !identifier.safeParse(id).success) return { error: "Vehicle not found." }
  const parsed = vehicleInput.safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)

  const { customer_id, ...vehicle } = parsed.data
  vehicle.vin = vehicle.vin?.toUpperCase() ?? null
  if (vehicle.vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vehicle.vin)) return { error: "Enter a valid 17-character VIN or leave it blank." }

  const command = id ? db.from("vehicles").update(vehicle).eq("studio_id", studio.id).eq("id", id).eq("customer_id", customer_id)
    : db.from("vehicles").insert({ ...vehicle, customer_id, studio_id: studio.id })
  const { data, error } = await command.select("id").single()
  if (error) return { error: error.code === "23505" ? "This VIN already exists in your studio." : "Unable to save the vehicle." }
  redirect(`/${slug}/vehicles/${data.id}`)
}

export async function saveService(slug: string, id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (!writeRoles.has(role)) return { error: "Your role cannot edit services." }
  if (id && !identifier.safeParse(id).success) return { error: "Service not found." }
  const parsed = serviceInput.safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)

  const isPackage = form.get("kind") === "package"
  const components = z.array(identifier).max(20).safeParse(isPackage ? [...new Set(form.getAll("components"))] : [])
  if (!components.success || (isPackage && components.data.length < 2)) return { error: "Select at least two services for the package." }

  const { data, error } = await db.rpc("save_catalog_entry", {
    target_studio: studio.id, target_service: id, details: { ...parsed.data, is_package: isPackage }, components: components.data,
  })
  if (error?.code === "23505") return { error: "An active service already uses this name." }
  if (error?.code === "22023") return { error: "A package must contain individual services. Services already included in a package cannot become packages." }
  if (error?.code === "P0003") return { error: "An active plan is required to add catalog entries." }
  if (error || !data) return { error: "Unable to save the service." }
  redirect(`/${slug}/services/${data}`)
}

export async function archiveService(slug: string, id: string, archived: boolean, _: FormState): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (!writeRoles.has(role) || !identifier.safeParse(id).success) return { error: "You cannot change this service." }
  const { error } = await db.from("services").update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("studio_id", studio.id).eq("id", id).select("id").single()
  if (error) return { error: error.code === "23505" ? "An active service already uses this name." : "Unable to change the service status." }
  revalidatePath(`/${slug}/services/${id}`)
  return { notice: archived ? "Service archived." : "Service restored." }
}
