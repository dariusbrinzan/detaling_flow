import "server-only"
import sharp from "sharp"
import type { SupabaseClient } from "@supabase/supabase-js"

export async function documentImage(db: SupabaseClient, bucket: "studio-branding" | "customer-files", path: string, width: number) {
  const { data } = await db.storage.from(bucket).download(path)
  if (!data) return undefined
  try {
    const source = Buffer.from(await data.arrayBuffer())
    const image = await sharp(source, { limitInputPixels: 24_000_000 })
      .rotate().resize({ width, height: width, fit: "inside", withoutEnlargement: true }).png().toBuffer()
    return `data:image/png;base64,${image.toString("base64")}`
  } catch {
    return undefined
  }
}

export function studioLogo(db: SupabaseClient, studio: string, path: string | null | undefined) {
  return path === `${studio}/logo` ? documentImage(db, "studio-branding", path, 320) : undefined
}
