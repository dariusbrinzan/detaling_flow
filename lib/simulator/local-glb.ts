import type { Attribution, MeshSurface } from "./catalog"

export type EditableMeshPart = { id: string; name: string; materialName: string }
export type PartAssignments = Partial<Record<string, MeshSurface>>
export const maxVehicleGlbBytes = 64 * 1024 * 1024

type GlbMetadata = {
  asset?: { version?: string; extras?: { author?: unknown; license?: unknown; source?: unknown } }
  meshes?: unknown[]; buffers?: { uri?: unknown }[]; images?: { uri?: unknown }[]
}

function standaloneResources(resources: { uri?: unknown }[] | undefined) {
  return resources === undefined || (Array.isArray(resources) && resources.every((resource) =>
    resource && (resource.uri === undefined || (typeof resource.uri === "string" && resource.uri.startsWith("data:")))))
}

function attribution(asset: GlbMetadata["asset"]): Attribution | undefined {
  const { author, license, source } = asset?.extras ?? {}
  if (typeof author !== "string" || typeof license !== "string" || typeof source !== "string") return
  const match = license.match(/^(.*?)\s*\((https?:\/\/[^\s]+)\)$/)
  if (!match || !URL.canParse(source) || !["http:", "https:"].includes(new URL(source).protocol)) return
  return { author: author.replace(/\s*\(https?:\/\/[^\s]+\)$/, ""), license: match[1], licenseUrl: match[2], source }
}

export async function inspectLocalGlb(file: Blob) {
  if (file.size < 20 || file.size > maxVehicleGlbBytes) throw new Error("Choose a GLB file up to 64 MB.")
  const header = new DataView(await file.slice(0, 20).arrayBuffer())
  const jsonLength = header.getUint32(12, true)
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 ||
      header.getUint32(8, true) !== file.size || header.getUint32(16, true) !== 0x4e4f534a ||
      jsonLength === 0 || jsonLength % 4 !== 0 || 20 + jsonLength > file.size) {
    throw new Error("This file is not a valid glTF 2.0 binary model.")
  }

  let metadata: GlbMetadata
  try {
    metadata = JSON.parse(await file.slice(20, 20 + jsonLength).text())
  } catch {
    throw new Error("This file is not a valid glTF 2.0 binary model.")
  }
  if (metadata?.asset?.version !== "2.0" || !Array.isArray(metadata.meshes) || !metadata.meshes.length) {
    throw new Error("This GLB has no vehicle geometry.")
  }
  if (!standaloneResources(metadata.buffers) || !standaloneResources(metadata.images)) {
    throw new Error("Export a self-contained GLB with its buffers and textures embedded.")
  }

  return { credit: attribution(metadata.asset) }
}
