"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { fields, formError, identifier, minorUnits, notes, optionalId, text, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

const itemInput = z.object({
  service_id: optionalId, description: text(300), quantity: z.coerce.number().int().min(1).max(1000),
  unit_price_minor: minorUnits, tax_bps: minorUnits.pipe(z.number().max(10000)),
})
const quoteInput = z.object({
  customer_id: identifier, vehicle_id: identifier, discount_bps: minorUnits.pipe(z.number().max(10000)),
  deposit_minor: minorUnits, terms: notes,
})

export async function saveQuote(slug: string, id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (role === "detailer" || (id && !identifier.safeParse(id).success)) return { error: "You cannot edit this quotation." }

  const parsed = quoteInput.safeParse(fields(form))
  const descriptions = form.getAll("description")
  const services = form.getAll("service_id")
  const quantities = form.getAll("quantity")
  const prices = form.getAll("unit_price_minor")
  const taxes = form.getAll("tax_bps")
  const items = z.array(itemInput).min(1).max(30).safeParse(descriptions.map((description, index) => ({
    description, service_id: services[index], quantity: quantities[index], unit_price_minor: prices[index], tax_bps: taxes[index],
  })))
  if (!parsed.success) return formError(parsed.error)
  if (!items.success) return { error: "Check each item’s description, quantity, unit price and VAT rate." }

  const { data, error } = await db.rpc("save_quote", {
    target_studio: studio.id, target_quote: id, changes: parsed.data, lines: items.data,
  })
  if (error) return { error: error.code === "22023" ? "Check the customer, vehicle and deposit. Only drafts can be edited." : "Unable to save the quotation." }
  redirect(`/${slug}/quotes/${data}`)
}

export async function publishQuote(slug: string, id: string, _: FormState): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (role === "detailer" || !identifier.safeParse(id).success) return { error: "You cannot publish this quotation." }
  const { data, error } = await db.rpc("publish_quote", { target_studio: studio.id, target_quote: id })
  if (error || !data) return { error: "Unable to publish the quotation." }
  revalidatePath(`/${slug}/quotes/${id}`)
  return { notice: "Approval link is ready to share." }
}

export async function convertQuote(slug: string, id: string, _: FormState): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (role === "detailer" || !identifier.safeParse(id).success) return { error: "You cannot convert this quotation." }
  const { data, error } = await db.rpc("convert_quote", { target_studio: studio.id, target_quote: id })
  if (error || !data) return { error: "An accepted quotation is required." }
  redirect(`/${slug}/work-orders/${data}`)
}
