import { z } from "zod"

export const checklist = ["Body panels", "Glass", "Alloy wheels", "Tires", "Interior trim", "Upholstery", "Keys received", "Personal items noted"] as const
export const inspectionStage = { "check-in": "Check-in", "check-out": "Check-out" } as const
export const damageSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  type: z.enum(["scratch", "dent", "paint defect", "other"]),
  severity: z.enum(["minor", "moderate", "severe"]),
  description: z.string().trim().max(800),
})
export type Damage = z.infer<typeof damageSchema>
export const signatureSchema = z.array(z.array(z.tuple([
  z.number().min(0).max(500), z.number().min(0).max(160),
])).min(2).max(600)).min(1).max(25)
export type Signature = z.infer<typeof signatureSchema>
export type Inspection = {
  id: string
  customer_id: string
  vehicle_id: string
  stage: keyof typeof inspectionStage
  mileage: number
  checklist: string[]
  damage: Damage[]
  comments: string
  signed_by: string
  signature: Signature
  created_at: string
}

export const vehicleOutline = "M 133 20 Q 110 25 99 53 L 82 96 Q 69 117 67 146 L 67 331 Q 68 389 101 412 Q 137 434 180 434 Q 223 434 259 412 Q 292 389 293 331 L 293 146 Q 291 117 278 96 L 261 53 Q 250 25 227 20 Q 180 11 133 20 Z M 95 130 Q 180 97 265 130 L 238 174 Q 180 152 122 174 Z M 126 186 L 234 186 L 234 306 L 126 306 Z M 123 320 Q 180 335 237 320 L 260 366 Q 180 397 100 366 Z M 99 172 L 86 289 L 111 307 L 113 180 Z M 261 172 L 274 289 L 249 307 L 247 180 Z"

export function signaturePath(stroke: Signature[number]) {
  return stroke.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
}
