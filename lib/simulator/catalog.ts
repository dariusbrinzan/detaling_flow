export type CatalogModel = [name: string, years: number[]]
export type CatalogMake = [name: string, models: CatalogModel[]]
export type Catalog = { updated: string; makes: CatalogMake[] }
export type VehicleIdentity = { make: string; model: string; year: string }

export function normalizeVehicleName(value: string) {
  return value.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

export function findMake(catalog: Catalog | null, make: string) {
  const normalized = normalizeVehicleName(make)
  return catalog?.makes.find(([name]) => normalizeVehicleName(name) === normalized)
}

export function findModel(make: CatalogMake | undefined, model: string) {
  const normalized = normalizeVehicleName(model)
  return make?.[1].find(([name]) => normalizeVehicleName(name) === normalized)
}
