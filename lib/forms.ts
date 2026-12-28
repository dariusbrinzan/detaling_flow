import { z } from "zod"

export type FormState = { error?: string; notice?: string }

export const optionalText = (limit: number) => z.string().trim().max(limit).transform((value) => value || null)
export const text = (limit: number) => z.string().trim().min(1).max(limit)
export const notes = z.string().trim().max(8000)
export const identifier = z.uuid()
export const optionalDate = z.union([z.iso.date(), z.literal("")]).transform((value) => value || null)
export const optionalId = z.union([identifier, z.literal("")]).transform((value) => value || null)
export const minorUnits = z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/).transform((value) => {
  const [whole, fraction = ""] = value.split(".")
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"))
})

export function fields(form: FormData) {
  return Object.fromEntries([...form].filter(([key]) => !key.startsWith("$ACTION_")))
}

export function formError(error: z.ZodError): FormState {
  const issue = error.issues[0]
  const field = String(issue.path.join(" ")).replaceAll("_", " ")
  return { error: field ? `Check ${field}. ${issue.message}` : issue.message }
}
