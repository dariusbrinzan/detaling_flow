import sharp from "sharp"
import { z } from "zod"
import { allowRequest } from "@/lib/security/rate-limit"
import { supabaseConfig } from "@/lib/supabase/env"
import { serverClient } from "@/lib/supabase/server"

export const maxDuration = 120
const inputLimit = 3_800_000
const finish = z.enum(["gloss", "satin", "matte"])
const options = z.object({
  body: z.boolean(), trim: z.boolean(), bodyColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  bodyFinish: finish, trimFinish: finish,
}).refine(({ body, trim }) => body || trim)

export async function POST(request: Request) {
  const secret = process.env.OPENAI_API_KEY
  if (!secret || !supabaseConfig() || process.env.DETAILFLOW_DEMO_MODE === "true") return new Response(null, { status: 503 })

  const requestedOrigin = request.headers.get("origin")
  const configuredOrigin = process.env.APP_URL ? new URL(process.env.APP_URL).origin : undefined
  if (!requestedOrigin || (requestedOrigin !== new URL(request.url).origin && requestedOrigin !== configuredOrigin)) {
    return new Response(null, { status: 403 })
  }

  const db = await serverClient()
  const { data: auth } = await db.auth.getClaims()
  const user = auth?.claims.sub
  if (!user) return new Response(null, { status: 401 })
  const { data: membership } = await db.from("memberships").select("studio_id").eq("user_id", user).limit(1)
  if (!membership?.length) return new Response(null, { status: 403 })

  if (Number(request.headers.get("content-length")) > inputLimit) return new Response(null, { status: 413 })
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) return new Response(null, { status: 415 })
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return new Response(null, { status: 400 })
  }
  const input = form.get("image")
  if (!(input instanceof File) || input.type !== "image/jpeg" || input.size < 3 || input.size > inputLimit) {
    return new Response(null, { status: 400 })
  }

  let settings: z.infer<typeof options>
  let jpeg: Uint8Array<ArrayBuffer>
  try {
    settings = options.parse(JSON.parse(String(form.get("settings"))))
    const original = new Uint8Array(await input.arrayBuffer())
    if (original[0] !== 0xff || original[1] !== 0xd8 || original[2] !== 0xff) return new Response(null, { status: 415 })
    jpeg = new Uint8Array(await sharp(original, { limitInputPixels: 4_000_000 })
      .rotate().resize({ width: 1500, height: 1500, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer())
  } catch {
    return new Response(null, { status: 400 })
  }
  if (!(await allowRequest(`simulator-render:${user}`, 5, 3600))) return new Response(null, { status: 429 })

  const prompt = [
    "Edit this exact photograph for a vehicle wrap consultation.",
    settings.body ? `Apply ${settings.bodyFinish} automotive vinyl in color ${settings.bodyColor} to the original painted exterior body panels, following every panel edge.` : "Keep the original paint exactly.",
    settings.trim ? `Change only the polished chrome window surrounds and bright chrome grille exterior trim to ${settings.trimFinish} near-black. Preserve the grille pattern and all openings.` : "Keep the trim exactly as photographed.",
    "Retain the exact car, year cues, body geometry, existing grille mesh, panel gaps, wheels, tires, lights, glass, scene, camera perspective, crop and dimensions. Do not recolor the glass, wheels, tires, lights, plates, interior or background. Match the original lighting direction, reflections and shadows. Finish should look applied to the photographed substrate. No text, graphics or new markings.",
  ].join(" ")
  const payload = new FormData()
  payload.set("model", process.env.OPENAI_SIMULATOR_MODEL ?? "gpt-image-2.5-flare")
  payload.set("image", new Blob([jpeg], { type: "image/jpeg" }), "vehicle.jpg")
  payload.set("prompt", prompt)
  payload.set("size", "auto")
  payload.set("quality", "medium")
  payload.set("output_format", "webp")

  try {
    const response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST", headers: { Authorization: `Bearer ${secret}` }, body: payload,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(102_000)]),
    })
    if (!response.ok) return new Response(null, { status: response.status === 429 ? 429 : 502 })
    const result = await response.json() as { data?: { b64_json?: string }[] }
    const encoded = result.data?.[0]?.b64_json
    if (!encoded) return new Response(null, { status: 502 })
    return new Response(new Uint8Array(Buffer.from(encoded, "base64")), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store" },
    })
  } catch {
    return new Response(null, { status: 502 })
  }
}
