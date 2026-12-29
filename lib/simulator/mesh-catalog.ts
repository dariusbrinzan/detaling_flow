import { z } from "zod"
import { meshSurfaceNames, type Coverage, type MeshVehicle } from "./catalog"

const text = z.string().trim().min(1).max(200)
const https = z.url({ protocol: /^https$/ }).max(2048).refine((value) => {
  const url = new URL(value)
  return !url.username && !url.password
})
const asset = z.string().max(2048).refine((value) => {
  const path = value.startsWith("/simulator/vehicles/") && /^[\w./-]+\.glb$/i.test(value) && !value.includes("..")
  return path || (https.safeParse(value).success && new URL(value).pathname.toLowerCase().endsWith(".glb"))
})
const surfaces = z.partialRecord(z.enum(meshSurfaceNames), z.array(text).min(1).max(100)).refine((value) => {
  const allNames = Object.values(value).flat()
  return Object.keys(value).some((key) => key !== "chrome") && new Set(allNames).size === allNames.length
})
const productionYear = z.number().int().min(1886).max(2100)
const vehicle = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  make: text,
  name: text,
  generation: text,
  year: text,
  file: asset,
  surfaces,
  hiddenMaterials: z.array(text).max(100).optional(),
  rotationY: z.number().min(-360).max(360).optional(),
  profileMatch: z.strictObject({ names: z.array(text).min(1).max(20), from: productionYear, to: productionYear })
    .refine(({ from, to }) => from <= to).optional(),
  credit: z.strictObject({ author: text, license: text, licenseUrl: https, source: https }),
}).refine(({ surfaces, hiddenMaterials }) => !hiddenMaterials?.some((name) => Object.values(surfaces).flat().includes(name)))

const manifest = z.strictObject({ version: z.literal(1), vehicles: z.array(z.unknown()).max(15000) })

export function readMeshCatalog(input: unknown, existingIds: readonly string[] = []): MeshVehicle[] {
  const parsed = manifest.safeParse(input)
  if (!parsed.success) return []
  const ids = new Set(existingIds)
  const catalog: MeshVehicle[] = []
  for (const row of parsed.data.vehicles) {
    const result = vehicle.safeParse(row)
    if (!result.success || ids.has(result.data.id)) continue
    const model = result.data
    const coverage: Coverage[] = ["full"]
    if (model.surfaces.hood && model.surfaces.frontBumper && model.surfaces.frontFenders) coverage.push("front")
    if (model.surfaces.hood) coverage.push("hood")
    catalog.push({ ...model, type: "mesh", supportsChrome: Boolean(model.surfaces.chrome), coverage })
    ids.add(model.id)
  }
  return catalog
}
