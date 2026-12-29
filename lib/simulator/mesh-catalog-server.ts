import "server-only"
import { vehicles } from "./catalog"
import { readMeshCatalog } from "./mesh-catalog"
import bundledCatalog from "./mesh-vehicles.json"

export async function vehicleCatalog() {
  const bundled = readMeshCatalog(bundledCatalog, vehicles.map(({ id }) => id))
  const base = [...vehicles, ...bundled]
  const source = process.env.VEHICLE_3D_CATALOG_URL
  if (!source) return base
  try {
    const url = new URL(source)
    if (url.protocol !== "https:" || url.username || url.password) return base
    const response = await fetch(url, { next: { revalidate: 300 }, signal: AbortSignal.timeout(3500) })
    if (!response.ok) return base
    return [...base, ...readMeshCatalog(await response.json(), base.map(({ id }) => id))]
  } catch {
    return base
  }
}
