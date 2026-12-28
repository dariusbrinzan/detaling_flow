"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { fields, formError, minorUnits, notes, optionalText, text, type FormState } from "@/lib/forms"
import { currencies, notificationEvents, readSchedule } from "@/lib/settings"
import { requireStudio } from "@/lib/workspace"

const settingsInput = z.object({
  name: text(120), email: z.union([z.email().max(254), z.literal("")]).transform((value) => value || null),
  phone: optionalText(40), address: optionalText(300), currency: z.enum(currencies),
  timezone: text(100), locale: z.enum(["en", "ro", "de"]), vat_bps: minorUnits.pipe(z.number().max(10000)),
  brand_color: z.string().regex(/^#[0-9a-f]{6}$/i), quote_terms: notes, warranty_terms: notes,
  booking_headline: optionalText(140), booking_description: notes, review_url: z.union([z.url({ protocol: /^https$/ }).max(1000), z.literal("")]),
})

export async function saveSettings(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  if (role !== "owner" && role !== "manager") return { error: "Your role cannot edit studio settings." }

  const parsed = settingsInput.safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)
  const schedule = readSchedule(form)
  if (!schedule) return { error: "Enter a start and end for each open day, with the start before the end." }
  const { booking_headline, booking_description, review_url, ...settings } = parsed.data
  const preferences = Object.fromEntries(Object.keys(notificationEvents).map((event) => [event, form.get(event) === "on"]))
  const { error } = await db.from("studios").update({
    ...settings, opening_hours: schedule, notification_preferences: { ...preferences, review_url },
    booking_settings: { enabled: form.get("booking_enabled") === "on", headline: booking_headline, description: booking_description },
  }).eq("id", studio.id).select("id").single()
  if (error) return { error: error.code === "22023" ? "Choose a valid time zone." : "Unable to save studio settings." }
  revalidatePath(`/${slug}`, "layout")
  return { notice: "Settings saved." }
}

export async function uploadLogo(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  if (role !== "owner" && role !== "manager") return { error: "Your role cannot edit the studio logo." }
  const file = form.get("logo")
  if (!(file instanceof File) || file.size < 12 || file.size > 1048576 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { error: "Choose a PNG, JPEG or WebP logo up to 1 MB." }
  }

  const bytes = Buffer.from(await file.slice(0, 12).arrayBuffer())
  const valid = file.type === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : file.type === "image/jpeg" ? bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
  if (!valid) return { error: "Choose a valid image file." }
  const path = `${studio.id}/logo`
  const { error: uploadError } = await db.storage.from("studio-branding").upload(path, file, { upsert: true, contentType: file.type })
  if (uploadError) return { error: "Unable to upload the logo." }
  const { error } = await db.from("studios").update({ logo_path: path }).eq("id", studio.id).select("id").single()
  if (error) return { error: "Unable to update the studio logo." }
  revalidatePath(`/${slug}/settings`)
  return { notice: "Logo uploaded." }
}
